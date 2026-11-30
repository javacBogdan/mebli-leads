// seed-demo adds an explicit portfolio dataset. It never runs at API startup.
package main

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"mebli/backend/internal/app"
	"mebli/backend/internal/domain"
)

func main() {
	assets := flag.String("assets", "../frontend/public/images", "generated reference images")
	dataDir := flag.String("data", "../.data/files", "API DATA_DIR")
	brand := flag.Bool("brand", false, "configure the fictional Poltava workshop")
	flag.Parse()
	if err := seed(*assets, *dataDir, *brand); err != nil {
		log.Fatal(err)
	}
}

func seed(assets, dataDir string, brand bool) error {
	ctx := context.Background()
	db, err := pgxpool.New(ctx, os.Getenv("DATABASE_URL"))
	if err != nil {
		return err
	}
	defer db.Close()
	tx, err := db.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	// Serialize seed runs and settings edits; all database changes commit together.
	var raw []byte
	if err = tx.QueryRow(ctx, "SELECT data FROM settings WHERE id=1 FOR UPDATE").Scan(&raw); err != nil {
		return err
	}
	var s domain.Settings
	if err = json.Unmarshal(raw, &s); err != nil {
		return err
	}
	var seeded int
	if err = tx.QueryRow(ctx, "SELECT count(*) FROM orders WHERE request_id LIKE 'portfolio-poltava-v1-%'").Scan(&seeded); err != nil {
		return err
	}
	if brand && seeded == 0 {
		s.Workshop = "Тиха майстерня"
		s.Address = "Полтава, Україна"
		s.Phone = "+380 •• ••• •• ••"
		s.Email = "studio@tykha.example"
		s.Details = "Демонстраційна майстерня для портфоліо. Контакти приховано; адреса .example не приймає листи. Замір і остаточна специфікація погоджуються перед виробництвом."
		s.Version++
		b, _ := json.Marshal(s)
		if _, err = tx.Exec(ctx, "UPDATE settings SET version=$1,data=$2 WHERE id=1", s.Version, b); err != nil {
			return err
		}
	}
	var owner string
	if err = tx.QueryRow(ctx, "SELECT id FROM users WHERE role='owner' AND active ORDER BY id LIMIT 1").Scan(&owner); err != nil {
		return err
	}
	base := domain.Brief{Kind: "kitchen", Layout: "straight", Width: 3000, Side: 2000, Height: 2400, Depth: 560, Upper: true, Drawers: 3, Shelves: 4, DoorType: "hinged", Tier: "standard", BudgetCents: 9000000}
	corner := base
	corner.Layout = "l"
	corner.Width = 3600
	corner.Side = 2100
	corner.Tall = 1
	corner.BudgetCents = 15000000
	wardrobe := domain.Brief{Kind: "wardrobe", Layout: "straight", Width: 2400, Height: 2500, Depth: 600, Shelves: 6, Drawers: 2, DoorType: "sliding", Tier: "premium", BudgetCents: 11000000}
	type sample struct {
		name, status, image, notes, leadTime, nextUK, nextRU string
		brief                                                domain.Brief
		days                                                 int
	}
	samples := []sample{
		{"Олена · кухня для квартири", "clarification", "kitchen-apartment.webp", "ДЕМОПРОЄКТ · Полтава, Поділ. Пряма кухня 3000 мм для квартири. Побажання: світлі фасади, дубовий акцент, три шухляди біля робочої зони. Посудомийна машина 600 мм — техніка клієнта, у вартість не входить. Потрібно уточнити розташування розеток і виводу води; виїзний замір ще не виконано. Зображення — згенерований референс стилю, не точна модель цього замовлення.", "4–5 тижнів після заміру", "Очікуємо схему комунікацій від клієнтки перед заміром", "Ждём схему коммуникаций от клиентки перед замером", base, 5},
		{"Андрій · кухня для родини", "proposal", "kitchen.webp", "ДЕМОПРОЄКТ · Полтава, Сади. Г-подібна кухня 3600 × 2100 мм, верхні шафи, пенал і блок шухляд. Обраний напрям: дуб і теплий світлий камінь. У розрахунку ламінована стільниця, а не натуральний камінь з референсу. Мийка, змішувач, техніка та їх підключення не входять. Перед виробництвом перевірити кут стін і вентиляційний короб. Зображення — згенерований орієнтир стилю; острів з референсу не входить до складу.", "5–7 тижнів після погодження", "Три варіанти готові. Обговорити комплектацію та погодити замір", "Три варианта готовы. Обсудить комплектацию и согласовать замер", corner, 9},
		{"Марія · шафа в передпокій", "approved", "wardrobe.webp", "ДЕМОПРОЄКТ · Полтава, Центр. Шафа-купе 2400 × 2500 × 600 мм: три секції, полиці й дві шухляди, розсувні двері. Клієнтка погодила преміум-комплектацію з ЛДСП Egger та фурнітурою Hettich. Відтінок і напрям текстури остаточно затверджуються за фізичним зразком. Підсвітка, дзеркало й лавка з референсу не входять. Зображення — згенерований референс, не фотографія виконаних робіт.", "4–6 тижнів після затвердження декору", "Погодити фізичний зразок декору та дату монтажу", "Согласовать физический образец декора и дату монтажа", wardrobe, 12},
	}
	if err = os.MkdirAll(dataDir, 0700); err != nil {
		return err
	}
	created := 0
	var createdFiles []string
	committed := false
	defer func() {
		if !committed {
			for _, name := range createdFiles {
				_ = os.Remove(name)
			}
		}
	}()
	for i, sample := range samples {
		key := fmt.Sprintf("portfolio-poltava-v1-%d", i+1)
		var exists bool
		if err = tx.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM orders WHERE request_id=$1)", key).Scan(&exists); err != nil {
			return err
		}
		if exists {
			continue
		}
		sample.brief.Notes = sample.notes
		estimate, calcs, e := domain.MakeEstimate(s, sample.brief)
		if e != nil {
			return fmt.Errorf("%s: %w", key, e)
		}
		if !estimate.Supported || len(calcs) != 3 {
			return fmt.Errorf("unsupported demo %s", key)
		}
		for j := range calcs {
			v := calcs[j].Input
			v.DeliveryCents = 120000
			if i == 2 {
				v.DiscountCents = 150000
			}
			calcs[j], e = domain.Calculate(s, v)
			if e != nil {
				return e
			}
		}
		photoID := app.ID()
		photo, e := os.ReadFile(filepath.Join(assets, sample.image))
		if e != nil {
			return e
		}
		if e = os.WriteFile(filepath.Join(dataDir, photoID), photo, 0600); e != nil {
			return e
		}
		createdFiles = append(createdFiles, filepath.Join(dataDir, photoID))
		start := time.Now().UTC().AddDate(0, 0, -sample.days)
		updated := time.Now().UTC().Add(-time.Duration(3-i) * time.Hour)
		o := domain.Order{Demo: true, ID: app.ID(), Version: 1, Name: sample.name, Phone: fmt.Sprintf("+380 •• ••• •• 0%d", i+1), Email: fmt.Sprintf("client%d@portfolio.example", i+1), Language: "uk", Brief: sample.brief, Estimate: estimate, Status: sample.status, Assignee: owner, CreatedAt: start, UpdatedAt: updated, Variants: calcs, Photos: []domain.Photo{{ID: photoID, Name: "Референс стилю · згенероване зображення.webp", MIME: "image/webp"}}, Events: []domain.Event{
			{At: start, Actor: "Демо · клієнт", Text: "Заявку отримано через форму", TextRU: "Заявка получена через форму"},
			{At: start.Add(24 * time.Hour), Actor: "Демо · менеджер", Text: "Уточнено розміри та побажання; підготовлено три комплектації", TextRU: "Уточнены размеры и пожелания; подготовлены три комплектации"},
			{At: updated, Actor: "Демо · менеджер", Text: sample.nextUK, TextRU: sample.nextRU},
		}}
		if i > 0 {
			o.Revision = 1
		}
		if err = tx.QueryRow(ctx, "INSERT INTO orders(id,request_id,version,data,created_at) VALUES($1,$2,1,'{}',$3) RETURNING number", o.ID, key, start).Scan(&o.Number); err != nil {
			return err
		}
		b, _ := json.Marshal(o)
		if _, err = tx.Exec(ctx, "UPDATE orders SET data=$1 WHERE id=$2", b, o.ID); err != nil {
			return err
		}
		if o.Revision > 0 {
			snapshot := s
			snapshot.TelegramChat = ""
			snapshot.TelegramEnabled = false
			r := domain.Revision{ID: app.ID(), Number: 1, OrderID: o.ID, CreatedAt: updated, Actor: "Демо · менеджер", FormulaVersion: "modules-v1", Settings: snapshot, Order: o, Variants: calcs, Terms: domain.ProposalTerms{Language: "uk", LeadTime: sample.leadTime, Payment: "50% після погодження специфікації; 50% після монтажу. Умови демонстраційні.", ValidDays: 14, Note: "ДЕМОНСТРАЦІЙНА ПРОПОЗИЦІЯ · Полтава. Вартість орієнтовна.\nВключено: меблеві модулі зі специфікації, фурнітура, збирання та монтаж; доставка містом — 1 200 грн окремим рядком.\nНе включено: техніка, мийка, змішувач, підключення комунікацій, підсвітка та декор з референсів. Підйом без ліфта погоджується окремо.\nНаступний крок: погодити комплектацію, контрольний замір і фізичні зразки матеріалів. Після заміру уточнюються розміри й остаточна ціна. Контакти приховано для портфоліо."}}
			b, _ = json.Marshal(r)
			if _, err = tx.Exec(ctx, "INSERT INTO revisions(id,order_id,number,data) VALUES($1,$2,1,$3)", r.ID, o.ID, b); err != nil {
				return err
			}
		}
		created++
	}
	if err = tx.Commit(ctx); err != nil {
		return err
	}
	committed = true
	fmt.Printf("Created %d portfolio orders; existing orders preserved. No notification jobs queued.\n", created)
	return nil
}
