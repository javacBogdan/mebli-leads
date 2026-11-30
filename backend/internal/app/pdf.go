package app

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"html/template"
	"io"
	"mebli/backend/internal/domain"
	"mebli/backend/templates"
	"mime/multipart"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"reflect"
	"strings"
	"time"
	_ "time/tzdata"
)

func (a *App) revision(ctx context.Context, id string) (domain.Revision, error) {
	var rev domain.Revision
	var b []byte
	err := a.DB.QueryRow(ctx, "SELECT data FROM revisions WHERE id=$1", id).Scan(&b)
	if err != nil {
		return rev, err
	}
	err = json.Unmarshal(b, &rev)
	return rev, err
}
func money(n int64) string {
	digits := fmt.Sprintf("%d", n/100)
	parts := []string{}
	for len(digits) > 3 {
		parts = append([]string{digits[len(digits)-3:]}, parts...)
		digits = digits[:len(digits)-3]
	}
	parts = append([]string{digits}, parts...)
	return strings.Join(parts, " ") + fmt.Sprintf(",%02d", n%100)
}
func renderProposal(rev domain.Revision) ([]byte, error) {
	ru := rev.Terms.Language == "ru"
	tr := func(uk, r string) string {
		if ru {
			return r
		}
		return uk
	}
	font, err := templates.Files.ReadFile("fonts/NotoSans.ttf")
	if err != nil {
		return nil, err
	}
	zone, _ := time.LoadLocation("Europe/Kyiv")
	stamp := rev.CreatedAt.In(zone)
	data := map[string]any{"Lang": rev.Terms.Language, "Font": template.URL(base64.StdEncoding.EncodeToString(font)), "Workshop": rev.Settings.Workshop, "Address": rev.Settings.Address, "Phone": rev.Settings.Phone, "Email": rev.Settings.Email, "Details": rev.Settings.Details, "Number": fmt.Sprintf("%04d", rev.Order.Number), "Revision": rev.Number, "Date": rev.CreatedAt.Format("02.01.2006"), "Client": rev.Order.Name, "ClientPhone": rev.Order.Phone, "ClientEmail": rev.Order.Email, "Dimensions": fmt.Sprintf("%d × %d × %d мм", rev.Order.Brief.Width, rev.Order.Brief.Height, rev.Order.Brief.Depth), "Furniture": tr("Кухня", "Кухня"), "LeadTime": rev.Terms.LeadTime, "Payment": rev.Terms.Payment, "Note": rev.Terms.Note, "ValidUntil": rev.CreatedAt.AddDate(0, 0, rev.Terms.ValidDays).Format("02.01.2006")}
	if rev.Order.Brief.Kind == "wardrobe" {
		data["Furniture"] = tr("Шафа", "Шкаф")
	}
	data["Date"] = stamp.Format("02.01.2006")
	data["ValidUntil"] = stamp.AddDate(0, 0, rev.Terms.ValidDays).Format("02.01.2006")
	labels := map[string][2]string{"QuoteLabel": {"Пропозиція", "Предложение"}, "Approx": {"Приблизний розрахунок", "Примерный расчёт"}, "Eyebrow": {"Створено для вашого простору", "Создано для вашего пространства"}, "Title": {"Меблі, які пасують саме вам", "Мебель, которая подходит именно вам"}, "Intro": {"Порівняйте комплектації та оберіть свій варіант.", "Сравните комплектации и выберите свой вариант."}, "VariantsLabel": {"Ваші варіанти", "Ваши варианты"}, "BodyLabel": {"Корпус", "Корпус"}, "FacadeLabel": {"Фасади", "Фасады"}, "HardwareLabel": {"Фурнітура", "Фурнитура"}, "DeliveryLabel": {"Доставка", "Доставка"}, "DiscountLabel": {"Знижка", "Скидка"}, "CompositionLabel": {"склад меблів", "состав мебели"}, "ModuleLabel": {"Модуль", "Модуль"}, "SizeLabel": {"Ш × В × Г, мм", "Ш × В × Г, мм"}, "FillingLabel": {"Наповнення", "Наполнение"}, "ConditionsLabel": {"Терміни та умови", "Сроки и условия"}, "TimeLabel": {"Виготовлення", "Изготовление"}, "PaymentLabel": {"Оплата", "Оплата"}, "ValidLabel": {"Пропозиція дійсна до", "Предложение действительно до"}, "Disclaimer": {"Приблизна вартість уточнюється після заміру та погодження конструкції. Побутова техніка й підключення комунікацій не включені. Доставка включена лише в зазначеній сумі.", "Примерная стоимость уточняется после замера и согласования конструкции. Бытовая техника и подключение коммуникаций не включены. Доставка включена только в указанной сумме."}}
	for k, v := range labels {
		data[k] = tr(v[0], v[1])
	}
	prices := map[string]domain.Price{}
	for _, p := range rev.Settings.Prices {
		prices[p.ID] = p
	}
	priceName := func(id string) string { p := prices[id]; return tr(p.Name, p.NameRU) }
	variants := []map[string]any{}
	for _, c := range rev.Variants {
		p := c.Input.Package
		hardware := []string{}
		for _, line := range c.Lines {
			category := domain.PriceCategory(prices[line.PriceID])
			if category == "hinge" || category == "slide" || category == "sliding" {
				hardware = append(hardware, priceName(line.PriceID))
			}
		}
		mods := []map[string]string{}
		for _, m := range c.Input.Modules {
			name := m.Template
			for _, t := range rev.Settings.Templates {
				if t.ID == m.Template {
					name = tr(t.Name, t.NameRU)
				}
			}
			mods = append(mods, map[string]string{"Name": name, "Size": fmt.Sprintf("%d × %d × %d", m.Width, m.Height, m.Depth), "Filling": fmt.Sprintf(tr("полиці: %d · двері: %d · шухляди: %d", "полки: %d · двери: %d · ящики: %d"), m.Shelves, m.Doors, m.Drawers)})
		}
		variants = append(variants, map[string]any{"Name": tr(p.Name, p.NameRU), "Total": money(c.TotalCents), "Board": priceName(p.Board), "Facade": priceName(p.Facade), "Hardware": strings.Join(hardware, "; "), "Delivery": money(c.Input.DeliveryCents), "Discount": money(c.Input.DiscountCents), "Modules": mods})
	}
	data["Variants"] = variants
	data["Compositions"] = variants
	same := len(rev.Variants) > 1
	for _, c := range rev.Variants {
		if !reflect.DeepEqual(c.Input.Modules, rev.Variants[0].Input.Modules) {
			same = false
		}
	}
	if same {
		data["Compositions"] = []map[string]any{{"Name": tr("Спільний склад", "Общий состав"), "Modules": variants[0]["Modules"]}}
	}
	source, err := templates.Files.ReadFile("proposal.html")
	if err != nil {
		return nil, err
	}
	t, err := template.New("proposal").Parse(string(source))
	if err != nil {
		return nil, err
	}
	var out bytes.Buffer
	err = t.Execute(&out, data)
	return out.Bytes(), err
}
func (a *App) preview(w http.ResponseWriter, r *http.Request) {
	rev, err := a.revision(r.Context(), r.PathValue("id"))
	if err != nil {
		fail(w, 404, "not_found")
		return
	}
	b, err := renderProposal(rev)
	if err != nil {
		a.internal(w, err)
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; font-src data:; frame-ancestors 'self'")
	w.Write(b)
}
func (a *App) pdf(w http.ResponseWriter, r *http.Request) {
	select {
	case a.pdfSlots <- struct{}{}:
		defer func() { <-a.pdfSlots }()
	case <-r.Context().Done():
		fail(w, 503, "pdf_unavailable_retry")
		return
	}
	rev, err := a.revision(r.Context(), r.PathValue("id"))
	if err != nil {
		fail(w, 404, "not_found")
		return
	}
	path := filepath.Join(a.DataDir, "proposal-"+rev.ID+".pdf")
	if _, err = os.Stat(path); os.IsNotExist(err) {
		html, e := renderProposal(rev)
		if e != nil {
			a.internal(w, e)
			return
		}
		b, e := a.convertPDF(r.Context(), html)
		if e != nil {
			fail(w, 503, "pdf_unavailable_retry")
			return
		}
		tmp, e := os.CreateTemp(a.DataDir, "pdf-*.tmp")
		if e != nil {
			a.internal(w, e)
			return
		}
		defer os.Remove(tmp.Name())
		_, e = tmp.Write(b)
		closeErr := tmp.Close()
		if e == nil {
			e = closeErr
		}
		if e != nil {
			a.internal(w, e)
			return
		}
		if e = os.Rename(tmp.Name(), path); e != nil {
			if _, statErr := os.Stat(path); statErr != nil {
				a.internal(w, e)
				return
			}
		}
	}
	w.Header().Set("Content-Type", "application/pdf")
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="mebli-%04d-v%d-%s.pdf"`, rev.Order.Number, rev.Number, rev.Terms.Language))
	http.ServeFile(w, r, path)
}
func (a *App) convertPDF(ctx context.Context, html []byte) ([]byte, error) {
	ctx, cancel := context.WithTimeout(ctx, 60*time.Second)
	defer cancel()
	if a.ChromePath != "" {
		return a.localPDF(ctx, html)
	}
	var buf bytes.Buffer
	mw := multipart.NewWriter(&buf)
	part, err := mw.CreateFormFile("files", "index.html")
	if err != nil {
		return nil, err
	}
	if _, err = part.Write(html); err != nil {
		return nil, err
	}
	mw.WriteField("preferCssPageSize", "true")
	mw.WriteField("printBackground", "true")
	mw.Close()
	req, err := http.NewRequestWithContext(ctx, "POST", a.PDFURL+"/forms/chromium/convert/html", &buf)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", mw.FormDataContentType())
	resp, err := a.client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return nil, fmt.Errorf("pdf service status %d", resp.StatusCode)
	}
	b, err := io.ReadAll(io.LimitReader(resp.Body, 25<<20))
	if err != nil {
		return nil, err
	}
	if !bytes.HasPrefix(b, []byte("%PDF-")) {
		return nil, fmt.Errorf("invalid PDF response")
	}
	return b, nil
}

// Optional native renderer for local development. Docker uses the isolated
// Gotenberg service. Content is a trusted escaped template with embedded fonts.
func (a *App) localPDF(ctx context.Context, html []byte) ([]byte, error) {
	dir, err := os.MkdirTemp(a.DataDir, "chromium-")
	if err != nil {
		return nil, err
	}
	defer os.RemoveAll(dir)
	dir, err = filepath.Abs(dir)
	if err != nil {
		return nil, err
	}
	source := filepath.Join(dir, "index.html")
	target := filepath.Join(dir, "proposal.pdf")
	if err = os.WriteFile(source, html, 0600); err != nil {
		return nil, err
	}
	urlPath := filepath.ToSlash(source)
	if filepath.VolumeName(source) != "" {
		urlPath = "/" + urlPath
	}
	u := url.URL{Scheme: "file", Path: urlPath}
	cmd := exec.CommandContext(ctx, a.ChromePath, "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--user-data-dir="+filepath.Join(dir, "profile"), "--no-pdf-header-footer", "--print-to-pdf="+target, u.String())
	if err = cmd.Run(); err != nil {
		return nil, fmt.Errorf("local chromium failed: %w", err)
	}
	b, err := os.ReadFile(target)
	if err != nil {
		return nil, err
	}
	if !bytes.HasPrefix(b, []byte("%PDF-")) {
		return nil, fmt.Errorf("invalid local PDF")
	}
	return b, nil
}
