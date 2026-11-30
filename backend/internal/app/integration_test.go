package app

import (
	"bytes"
	"context"
	"encoding/json"
	"image"
	"image/png"
	"io"
	"mebli/backend/internal/domain"
	"mime/multipart"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestIntegrationWorkflow(t *testing.T) {
	dsn := os.Getenv("TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("set TEST_DATABASE_URL for a dedicated mebli_test database")
	}
	u, err := url.Parse(dsn)
	if err != nil || !strings.HasSuffix(u.Path, "_test") {
		t.Fatal("integration tests require a database ending in _test")
	}
	t.Setenv("DATABASE_URL", dsn)
	t.Setenv("OWNER_EMAIL", "integration@mebli.local")
	t.Setenv("OWNER_PASSWORD", "Integration-Test-Password-2026")
	t.Setenv("OWNER_NAME", "Integration owner")
	t.Setenv("DATA_DIR", t.TempDir())
	t.Setenv("TELEGRAM_BOT_TOKEN", "")
	a, err := New(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	defer a.DB.Close()
	server := httptest.NewServer(a.Routes())
	defer server.Close()
	jar, _ := cookiejar.New(nil)
	owner := &http.Client{Jar: jar, Timeout: 90 * time.Second}
	anon := &http.Client{Timeout: 90 * time.Second}
	request := func(client *http.Client, method, path string, body any, want int) []byte {
		t.Helper()
		var rd io.Reader
		if body != nil {
			b, _ := json.Marshal(body)
			rd = bytes.NewReader(b)
		}
		r, _ := http.NewRequest(method, server.URL+"/api/v1"+path, rd)
		r.Header.Set("Content-Type", "application/json")
		resp, e := client.Do(r)
		if e != nil {
			t.Fatal(e)
		}
		defer resp.Body.Close()
		out, _ := io.ReadAll(resp.Body)
		if resp.StatusCode != want {
			t.Fatalf("%s %s: status=%d want=%d %s", method, path, resp.StatusCode, want, string(out))
		}
		return out
	}
	request(anon, "GET", "/orders", nil, 401)
	request(owner, "POST", "/auth/login", map[string]string{"email": "integration@mebli.local", "password": "Integration-Test-Password-2026"}, 200)
	// Enable the queue without a real token: no message is sent outside the test.
	s, err := a.Settings(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	currentVersion := s.Version
	s = domain.DefaultSettings()
	s.Version = currentVersion
	s.TelegramEnabled = true
	s.TelegramChat = "-100000000"
	json.Unmarshal(request(owner, "PUT", "/settings", s, 200), &s)
	in := domain.LeadInput{Name: "API integration kitchen", Phone: "+380000000000", Language: "uk", RequestID: ID(), Brief: domain.Brief{Kind: "kitchen", Layout: "straight", Width: 3000, Height: 2400, Depth: 560, Upper: true, Drawers: 3, Tier: "standard"}}
	public := request(anon, "POST", "/public/leads", in, 201)
	var receipt struct {
		Number   int64           `json:"number"`
		Estimate domain.Estimate `json:"estimate"`
	}
	json.Unmarshal(public, &receipt)
	if !receipt.Estimate.Supported || strings.Contains(string(public), "costCents") || strings.Contains(string(public), "markup") || strings.Contains(string(public), in.Phone) {
		t.Fatal("public response leaks internals or has no range")
	}
	replay := request(anon, "POST", "/public/leads", in, 200)
	if !bytes.Equal(bytes.TrimSpace(public), bytes.TrimSpace(replay)) {
		t.Fatal("idempotency response changed")
	}
	var orders []domain.Order
	json.Unmarshal(request(owner, "GET", "/orders", nil, 200), &orders)
	var order domain.Order
	for _, o := range orders {
		if o.Number == receipt.Number {
			order = o
		}
	}
	if order.ID == "" || len(order.Variants) != 3 {
		t.Fatal("lead did not persist all variants")
	}
	// Content sniffing rejects disguised HTML even when it is called .png.
	photoUpload := func(data []byte, want int) {
		t.Helper()
		var b bytes.Buffer
		mw := multipart.NewWriter(&b)
		p, _ := mw.CreateFormFile("photos", "reference.png")
		p.Write(data)
		mw.Close()
		req, _ := http.NewRequest("POST", server.URL+"/api/v1/orders/"+order.ID+"/photos", &b)
		req.Header.Set("Content-Type", mw.FormDataContentType())
		resp, e := owner.Do(req)
		if e != nil {
			t.Fatal(e)
		}
		defer resp.Body.Close()
		body, _ := io.ReadAll(resp.Body)
		if resp.StatusCode != want {
			t.Fatalf("upload status %d %s", resp.StatusCode, body)
		}
		if want == 200 {
			json.Unmarshal(body, &order)
		}
	}
	photoUpload([]byte("<html>bad</html>"), 400)
	var pngData bytes.Buffer
	png.Encode(&pngData, image.NewRGBA(image.Rect(0, 0, 4, 4)))
	photoUpload(pngData.Bytes(), 200)
	photoID := order.Photos[0].ID
	request(anon, "GET", "/photos/"+photoID, nil, 401)
	request(owner, "GET", "/photos/"+photoID, nil, 200)
	// A manager can quote orders but cannot change prices or create staff.
	password := "Manager-Integration-Password"
	var manager domain.User
	json.Unmarshal(request(owner, "POST", "/staff", map[string]string{"name": "Integration manager", "email": ID() + "@mebli.local", "password": password}, 201), &manager)
	mj, _ := cookiejar.New(nil)
	mc := &http.Client{Jar: mj, Timeout: time.Minute}
	request(mc, "POST", "/auth/login", map[string]string{"email": manager.Email, "password": password}, 200)
	request(mc, "GET", "/settings", nil, 403)
	request(mc, "PUT", "/settings", s, 403)
	request(mc, "POST", "/staff", map[string]string{}, 403)
	request(mc, "GET", "/orders", nil, 200)
	variants := []domain.VariantInput{}
	for _, c := range order.Variants {
		variants = append(variants, c.Input)
	}
	terms := domain.ProposalTerms{Language: "uk", ValidDays: 14, LeadTime: "4–6 тижнів", Payment: "50% передплата"}
	payload := map[string]any{"version": order.Version, "variants": variants, "terms": terms}
	var saved struct {
		Order    domain.Order    `json:"order"`
		Revision domain.Revision `json:"revision"`
	}
	json.Unmarshal(request(mc, "POST", "/orders/"+order.ID+"/revisions", payload, 201), &saved)
	firstID := saved.Revision.ID
	firstTotal := saved.Revision.Variants[0].TotalCents
	request(mc, "POST", "/orders/"+order.ID+"/revisions", payload, 409)
	order = saved.Order
	before := request(owner, "GET", "/revisions/"+firstID+"/preview", nil, 200)
	for i := range s.Prices {
		s.Prices[i].Cents *= 2
	}
	json.Unmarshal(request(owner, "PUT", "/settings", s, 200), &s)
	request(owner, "PUT", "/settings", domain.DefaultSettings(), 409)
	after := request(owner, "GET", "/revisions/"+firstID+"/preview", nil, 200)
	if !bytes.Equal(before, after) {
		t.Fatal("old proposal changed after price update")
	}
	payload["version"] = order.Version
	json.Unmarshal(request(owner, "POST", "/orders/"+order.ID+"/revisions", payload, 201), &saved)
	if saved.Revision.Variants[0].TotalCents <= firstTotal {
		t.Fatal("new prices not applied")
	}
	order = saved.Order
	request(owner, "PATCH", "/orders/"+order.ID, map[string]any{"version": order.Version, "status": "sent", "assignee": manager.ID, "name": order.Name, "phone": order.Phone, "email": order.Email, "brief": order.Brief}, 200)
	a.deliver(context.Background())
	var jobs int
	if err = a.DB.QueryRow(context.Background(), "SELECT count(*) FROM jobs WHERE delivered_at IS NULL AND attempts>0 AND last_error='telegram_token_missing'").Scan(&jobs); err != nil || jobs == 0 {
		t.Fatal("notification retry not persisted", err)
	}
	request(owner, "PATCH", "/staff/"+manager.ID, map[string]any{"active": false, "password": ""}, 200)
	request(mc, "GET", "/orders", nil, 401)
	if a.ChromePath != "" || os.Getenv("TEST_PDF") == "1" {
		for _, language := range []string{"uk", "ru"} {
			if language == "ru" {
				json.Unmarshal(request(owner, "GET", "/orders/"+order.ID, nil, 200), &order)
				terms.Language = "ru"
				terms.LeadTime = "4–6 недель"
				terms.Payment = "50% предоплата"
				payload["version"] = order.Version
				payload["terms"] = terms
				json.Unmarshal(request(owner, "POST", "/orders/"+order.ID+"/revisions", payload, 201), &saved)
			}
			pdf := request(owner, "GET", "/revisions/"+saved.Revision.ID+"/pdf", nil, 200)
			if !bytes.HasPrefix(pdf, []byte("%PDF-")) {
				t.Fatal("invalid PDF")
			}
			if out := os.Getenv("QA_OUTPUT_DIR"); out != "" {
				os.MkdirAll(out, 0700)
				if err = os.WriteFile(filepath.Join(out, "proposal-"+language+".pdf"), pdf, 0600); err != nil {
					t.Fatal(err)
				}
			}
		}
	}
	// Reopen the persisted record through a fresh pool, not in-memory test state.
	a2, err := New(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	defer a2.DB.Close()
	loaded, err := a2.order(context.Background(), order.ID)
	if err != nil || loaded.Name != in.Name || loaded.Revision < 2 {
		t.Fatal("persisted order could not be reloaded", err)
	}
	request(owner, "POST", "/auth/logout", map[string]any{}, 200)
	request(owner, "GET", "/orders", nil, 401)
}
