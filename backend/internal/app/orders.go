package app

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/mail"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"mebli/backend/internal/domain"
)

var statuses = map[string]bool{"new": true, "clarification": true, "calculation": true, "proposal": true, "sent": true, "approved": true, "declined": true}

func (a *App) publicConfig(w http.ResponseWriter, r *http.Request) {
	s, err := a.Settings(r.Context())
	if err != nil {
		a.internal(w, err)
		return
	}
	jsonResponse(w, 200, map[string]any{"workshop": s.Workshop, "phone": s.Phone, "email": s.Email, "address": s.Address})
}
func (a *App) catalog(w http.ResponseWriter, r *http.Request) {
	s, err := a.Settings(r.Context())
	if err != nil {
		a.internal(w, err)
		return
	}
	s.TelegramChat = ""
	jsonResponse(w, 200, s)
}
func (a *App) estimate(w http.ResponseWriter, r *http.Request) {
	var b domain.Brief
	if !decode(w, r, &b) {
		return
	}
	s, err := a.Settings(r.Context())
	if err != nil {
		a.internal(w, err)
		return
	}
	e, _, err := domain.MakeEstimate(s, b)
	if err != nil {
		fail(w, 422, err.Error())
		return
	}
	jsonResponse(w, 200, e)
}
func validLead(in domain.LeadInput) bool {
	if strings.TrimSpace(in.Name) == "" || len(in.Name) > 120 || len(in.Phone) < 7 || len(in.Phone) > 30 || len(in.Email) > 200 || len(in.Brief.Notes) > 4000 || len(in.RequestID) < 16 || len(in.RequestID) > 100 || (in.Language != "uk" && in.Language != "ru") || in.Brief.BudgetCents < 0 || in.Brief.BudgetCents > 10000000000 {
		return false
	}
	if in.Brief.Kind != "kitchen" && in.Brief.Kind != "wardrobe" {
		return false
	}
	if in.Email != "" {
		if _, err := mail.ParseAddress(in.Email); err != nil {
			return false
		}
	}
	return true
}
func (a *App) createLead(w http.ResponseWriter, r *http.Request)   { a.create(w, r, false) }
func (a *App) createManual(w http.ResponseWriter, r *http.Request) { a.create(w, r, true) }
func (a *App) create(w http.ResponseWriter, r *http.Request, manual bool) {
	var in domain.LeadInput
	if strings.HasPrefix(r.Header.Get("Content-Type"), "multipart/form-data") {
		r.Body = http.MaxBytesReader(w, r.Body, 52<<20)
		if err := r.ParseMultipartForm(1 << 20); err != nil {
			fail(w, 400, "invalid_upload")
			return
		}
		defer r.MultipartForm.RemoveAll()
		if err := json.Unmarshal([]byte(r.FormValue("payload")), &in); err != nil {
			fail(w, 400, "invalid_request")
			return
		}
	} else {
		if !decode(w, r, &in) {
			return
		}
	}
	if !validLead(in) {
		fail(w, 400, "invalid_lead")
		return
	}
	var existing []byte
	err := a.DB.QueryRow(r.Context(), "SELECT data FROM orders WHERE request_id=$1", in.RequestID).Scan(&existing)
	if err == nil {
		var o domain.Order
		if err = json.Unmarshal(existing, &o); err != nil {
			a.internal(w, err)
			return
		}
		if manual {
			jsonResponse(w, 200, o)
		} else {
			jsonResponse(w, 200, map[string]any{"number": o.Number, "estimate": o.Estimate})
		}
		return
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		a.internal(w, err)
		return
	}
	s, err := a.Settings(r.Context())
	if err != nil {
		a.internal(w, err)
		return
	}
	e, calcs, calcErr := domain.MakeEstimate(s, in.Brief)
	// A lead is never lost because a workshop has an incomplete price list.
	if calcErr != nil {
		e = domain.Estimate{Assumptions: []string{}, AssumptionsRU: []string{}}
		calcs = []domain.Calculation{}
	}
	actor := "Клієнт"
	assignee := ""
	if manual {
		actor = user(r).Name
		assignee = user(r).ID
	}
	now := time.Now().UTC()
	o := domain.Order{ID: ID(), Version: 1, Name: in.Name, Phone: in.Phone, Email: in.Email, Language: in.Language, Brief: in.Brief, Estimate: e, Status: "new", Assignee: assignee, CreatedAt: now, UpdatedAt: now, Variants: calcs, Events: []domain.Event{{At: now, Actor: actor, Text: "Заявку створено", TextRU: "Заявка создана"}}, Photos: []domain.Photo{}}
	if r.MultipartForm != nil {
		photos, err := a.storePhotos(r)
		if err != nil {
			fail(w, 400, err.Error())
			return
		}
		o.Photos = photos
	}
	committed := false
	defer func() {
		if !committed {
			a.removePhotos(o.Photos)
		}
	}()
	tx, err := a.DB.Begin(r.Context())
	if err != nil {
		a.internal(w, err)
		return
	}
	defer tx.Rollback(r.Context())
	err = tx.QueryRow(r.Context(), "INSERT INTO orders(id,request_id,version,data) VALUES($1,$2,1,'{}') ON CONFLICT(request_id) DO NOTHING RETURNING number", o.ID, in.RequestID).Scan(&o.Number)
	if errors.Is(err, pgx.ErrNoRows) {
		fail(w, 409, "duplicate_request_retry")
		return
	}
	if err != nil {
		a.internal(w, err)
		return
	}
	b, _ := json.Marshal(o)
	_, err = tx.Exec(r.Context(), "UPDATE orders SET data=$1 WHERE id=$2", b, o.ID)
	if err == nil {
		err = a.enqueue(r.Context(), tx, o.Number, "Нова заявка")
	}
	if err == nil {
		err = tx.Commit(r.Context())
	}
	if err != nil {
		a.internal(w, err)
		return
	}
	committed = true
	if manual {
		jsonResponse(w, 201, o)
	} else {
		jsonResponse(w, 201, map[string]any{"number": o.Number, "estimate": e})
	}
}
func (a *App) listOrders(w http.ResponseWriter, r *http.Request) {
	rows, err := a.DB.Query(r.Context(), "SELECT data FROM orders ORDER BY number DESC LIMIT 1000")
	if err != nil {
		a.internal(w, err)
		return
	}
	defer rows.Close()
	out := []domain.Order{}
	for rows.Next() {
		var b []byte
		var o domain.Order
		if err = rows.Scan(&b); err != nil {
			a.internal(w, err)
			return
		}
		if err = json.Unmarshal(b, &o); err != nil {
			a.internal(w, err)
			return
		}
		out = append(out, o)
	}
	if rows.Err() != nil {
		a.internal(w, rows.Err())
		return
	}
	jsonResponse(w, 200, out)
}
func (a *App) getOrder(w http.ResponseWriter, r *http.Request) {
	o, err := a.order(r.Context(), r.PathValue("id"))
	if errors.Is(err, pgx.ErrNoRows) {
		fail(w, 404, "not_found")
		return
	}
	if err != nil {
		a.internal(w, err)
		return
	}
	jsonResponse(w, 200, o)
}
func (a *App) updateOrder(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Version  int          `json:"version"`
		Status   string       `json:"status"`
		Assignee string       `json:"assignee"`
		Name     string       `json:"name"`
		Phone    string       `json:"phone"`
		Email    string       `json:"email"`
		Brief    domain.Brief `json:"brief"`
	}
	if !decode(w, r, &in) {
		return
	}
	o, err := a.order(r.Context(), r.PathValue("id"))
	if err != nil {
		fail(w, 404, "not_found")
		return
	}
	if !statuses[in.Status] || in.Version != o.Version {
		fail(w, 409, "conflict")
		return
	}
	if !validLead(domain.LeadInput{Name: in.Name, Phone: in.Phone, Email: in.Email, Language: o.Language, Brief: in.Brief, RequestID: "0123456789012345"}) {
		fail(w, 400, "invalid_lead")
		return
	}
	if in.Assignee != "" {
		var n int
		if err = a.DB.QueryRow(r.Context(), "SELECT count(*) FROM users WHERE id=$1 AND active", in.Assignee).Scan(&n); err != nil || n != 1 {
			fail(w, 400, "invalid_assignee")
			return
		}
	}
	text, ru := "Дані заявки оновлено", "Данные заявки обновлены"
	if o.Status != in.Status {
		labels := map[string][2]string{"new": {"Нова заявка", "Новая заявка"}, "clarification": {"Уточнення", "Уточнение"}, "calculation": {"У розрахунку", "В расчёте"}, "proposal": {"КП готово", "КП готово"}, "sent": {"КП надіслано", "КП отправлено"}, "approved": {"Погоджено", "Согласовано"}, "declined": {"Відмова", "Отказ"}}
		text = "Статус: " + labels[in.Status][0]
		ru = "Статус: " + labels[in.Status][1]
	}
	o.Status = in.Status
	o.Assignee = in.Assignee
	o.Name = in.Name
	o.Phone = in.Phone
	o.Email = in.Email
	o.Brief = in.Brief
	err = a.saveOrder(r.Context(), &o, in.Version, &domain.Event{At: time.Now().UTC(), Actor: user(r).Name, Text: text, TextRU: ru})
	if err != nil {
		if err.Error() == "conflict" {
			fail(w, 409, "conflict")
		} else {
			a.internal(w, err)
		}
		return
	}
	jsonResponse(w, 200, o)
}
func (a *App) calculate(w http.ResponseWriter, r *http.Request) {
	var in domain.VariantInput
	if !decode(w, r, &in) {
		return
	}
	s, err := a.Settings(r.Context())
	if err != nil {
		a.internal(w, err)
		return
	}
	c, err := domain.Calculate(s, in)
	if err != nil {
		fail(w, 422, err.Error())
		return
	}
	jsonResponse(w, 200, c)
}
func (a *App) createRevision(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Version  int                   `json:"version"`
		Variants []domain.VariantInput `json:"variants"`
		Terms    domain.ProposalTerms  `json:"terms"`
	}
	if !decode(w, r, &in) {
		return
	}
	if len(in.Variants) < 1 || len(in.Variants) > 3 || (in.Terms.Language != "uk" && in.Terms.Language != "ru") || in.Terms.ValidDays < 1 || in.Terms.ValidDays > 365 || len(in.Terms.LeadTime) > 200 || len(in.Terms.Payment) > 1000 || len(in.Terms.Note) > 4000 {
		fail(w, 400, "invalid_proposal")
		return
	}
	s, err := a.Settings(r.Context())
	if err != nil {
		a.internal(w, err)
		return
	}
	calcs := []domain.Calculation{}
	ids := map[string]bool{}
	for _, v := range in.Variants {
		if ids[v.ID] {
			fail(w, 400, "duplicate_variant")
			return
		}
		ids[v.ID] = true
		c, err := domain.Calculate(s, v)
		if err != nil {
			fail(w, 422, err.Error())
			return
		}
		calcs = append(calcs, c)
	}
	tx, err := a.DB.Begin(r.Context())
	if err != nil {
		a.internal(w, err)
		return
	}
	defer tx.Rollback(r.Context())
	var raw []byte
	err = tx.QueryRow(r.Context(), "SELECT data FROM orders WHERE id=$1 FOR UPDATE", r.PathValue("id")).Scan(&raw)
	if err != nil {
		fail(w, 404, "not_found")
		return
	}
	var o domain.Order
	if err = json.Unmarshal(raw, &o); err != nil {
		a.internal(w, err)
		return
	}
	if o.Version != in.Version {
		fail(w, 409, "conflict")
		return
	}
	o.Revision++
	o.Version++
	o.Variants = calcs
	o.UpdatedAt = time.Now().UTC()
	o.Events = append(o.Events, domain.Event{At: o.UpdatedAt, Actor: user(r).Name, Text: fmt.Sprintf("Збережено розрахунок v%d", o.Revision), TextRU: fmt.Sprintf("Сохранён расчёт v%d", o.Revision)})
	s.TelegramChat = ""
	s.TelegramEnabled = false
	rev := domain.Revision{ID: ID(), Number: o.Revision, OrderID: o.ID, CreatedAt: o.UpdatedAt, Actor: user(r).Name, FormulaVersion: "modules-v1", Settings: s, Order: o, Variants: calcs, Terms: in.Terms}
	b, _ := json.Marshal(rev)
	_, err = tx.Exec(r.Context(), "INSERT INTO revisions(id,order_id,number,data) VALUES($1,$2,$3,$4)", rev.ID, o.ID, rev.Number, b)
	if err == nil {
		b, _ = json.Marshal(o)
		_, err = tx.Exec(r.Context(), "UPDATE orders SET data=$1,version=$2 WHERE id=$3", b, o.Version, o.ID)
	}
	if err == nil {
		err = tx.Commit(r.Context())
	}
	if err != nil {
		a.internal(w, err)
		return
	}
	jsonResponse(w, 201, map[string]any{"order": o, "revision": rev})
}
func (a *App) listRevisions(w http.ResponseWriter, r *http.Request) {
	rows, err := a.DB.Query(r.Context(), "SELECT data FROM revisions WHERE order_id=$1 ORDER BY number DESC", r.PathValue("id"))
	if err != nil {
		a.internal(w, err)
		return
	}
	defer rows.Close()
	out := []domain.Revision{}
	for rows.Next() {
		var b []byte
		var rev domain.Revision
		if err = rows.Scan(&b); err != nil {
			a.internal(w, err)
			return
		}
		if err = json.Unmarshal(b, &rev); err != nil {
			a.internal(w, err)
			return
		}
		out = append(out, rev)
	}
	if rows.Err() != nil {
		a.internal(w, rows.Err())
		return
	}
	jsonResponse(w, 200, out)
}
