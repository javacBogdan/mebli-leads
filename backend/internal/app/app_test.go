package app

import (
	"bytes"
	"context"
	"encoding/json"
	"mebli/backend/internal/domain"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"
)

func TestProposalUsesSnapshotAndHidesInternalCosts(t *testing.T) {
	s := domain.DefaultSettings()
	mods, _ := domain.BuildModules(s, domain.Brief{Kind: "kitchen", Layout: "straight", Width: 1800, Height: 2400, Depth: 560})
	c, err := domain.Calculate(s, domain.VariantInput{Package: s.Packages[0], Modules: mods})
	if err != nil {
		t.Fatal(err)
	}
	for _, lang := range []string{"uk", "ru"} {
		rev := domain.Revision{ID: ID(), Number: 1, CreatedAt: time.Date(2026, 10, 28, 12, 0, 0, 0, time.UTC), Settings: s, Order: domain.Order{Number: 42, Name: "Олена <script>alert(1)</script>", Brief: domain.Brief{Kind: "kitchen", Width: 1800, Height: 2400, Depth: 560}}, Variants: []domain.Calculation{c}, Terms: domain.ProposalTerms{Language: lang, ValidDays: 14}}
		html, err := renderProposal(rev)
		if err != nil {
			t.Fatal(err)
		}
		text := string(html)
		if strings.Contains(text, "<script>") || strings.Contains(text, "ZgotmplZ") || strings.Contains(text, "собіварт") || strings.Contains(text, "себестоим") || strings.Contains(text, "Markup") {
			t.Fatal("unsafe or internal data in public proposal")
		}
		if !strings.Contains(text, "base64,") || !strings.Contains(text, "Олена &lt;script&gt;") {
			t.Fatal("font or escaping missing")
		}
	}
}
func TestOriginGuardBeforeHandler(t *testing.T) {
	a := &App{Origin: "http://localhost:5173"}
	called := false
	h := a.middleware(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { called = true }))
	r := httptest.NewRequest("POST", "/api/v1/orders", bytes.NewBufferString(`{}`))
	r.Header.Set("Origin", "https://attacker.example")
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != 403 || called {
		t.Fatal("CSRF origin not rejected")
	}
}

func TestProposalHardwareMatchesSlidingWardrobe(t *testing.T) {
	s := domain.DefaultSettings()
	s.Workshop = "Тиха майстерня"
	b := domain.Brief{Kind: "wardrobe", Width: 2400, Height: 2500, Depth: 600, Shelves: 6, Drawers: 2, DoorType: "sliding", Tier: "premium"}
	_, variants, err := domain.MakeEstimate(s, b)
	if err != nil {
		t.Fatal(err)
	}
	for _, lang := range []string{"uk", "ru"} {
		html, err := renderProposal(domain.Revision{CreatedAt: time.Now(), Settings: s, Order: domain.Order{Brief: b}, Variants: variants, Terms: domain.ProposalTerms{Language: lang, ValidDays: 14}})
		if err != nil {
			t.Fatal(err)
		}
		text := string(html)
		if !strings.Contains(text, "TopLine L") || !strings.Contains(text, "Hettich Actro") || !strings.Contains(text, "Тиха майстерня") {
			t.Fatal("actual wardrobe hardware or workshop identity missing")
		}
		if strings.Contains(text, "Blum 71B3550") {
			t.Fatal("unused hinges shown for sliding doors")
		}
	}
}
func TestInvalidJSONDoesNotPanic(t *testing.T) {
	for _, body := range []string{`{} {}`, `{"unexpected":true}`, `{`} {
		w := httptest.NewRecorder()
		r := httptest.NewRequest("POST", "/", strings.NewReader(body))
		var in struct{}
		if decode(w, r, &in) || w.Code != 400 {
			t.Fatal("invalid JSON accepted", body)
		}
	}
}
func TestTelegramErrorRedactsToken(t *testing.T) {
	a := &App{BotToken: "", client: &http.Client{Timeout: time.Second}}
	if err := a.sendTelegram(context.Background(), []byte(`{}`)); err == nil || strings.Contains(err.Error(), "https:") {
		t.Fatal("missing token not handled safely")
	}
}

func TestPDFServiceContractAndFailure(t *testing.T) {
	server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/forms/chromium/convert/html" || r.Method != "POST" {
			t.Error("unexpected PDF service route")
		}
		if err := r.ParseMultipartForm(1 << 20); err != nil {
			t.Fatal(err)
		}
		defer r.MultipartForm.RemoveAll()
		if r.FormValue("preferCssPageSize") != "true" || r.FormValue("printBackground") != "true" || len(r.MultipartForm.File["files"]) != 1 {
			t.Error("invalid Gotenberg contract")
		}
		w.Write([]byte("%PDF-1.4\nfixture"))
	}))
	defer server.Close()
	a := &App{PDFURL: server.URL, client: server.Client()}
	if b, err := a.convertPDF(context.Background(), []byte("<html>test</html>")); err != nil || !bytes.HasPrefix(b, []byte("%PDF-")) {
		t.Fatal(err)
	}
	failure := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { http.Error(w, "renderer unavailable", 503) }))
	defer failure.Close()
	a.PDFURL = failure.URL
	if _, err := a.convertPDF(context.Background(), []byte("test")); err == nil {
		t.Fatal("renderer failure was accepted")
	}
}
func TestGenerateQAHTML(t *testing.T) {
	if os.Getenv("GENERATE_QA_HTML") != "1" {
		t.Skip("optional visual QA fixture")
	}
	s := domain.DefaultSettings()
	b := domain.Brief{Kind: "kitchen", Layout: "straight", Width: 3000, Height: 2400, Depth: 560, Upper: true, Drawers: 3}
	_, cs, err := domain.MakeEstimate(s, b)
	if err != nil {
		t.Fatal(err)
	}
	for _, lang := range []string{"uk", "ru"} {
		rev := domain.Revision{ID: ID(), Number: 1, CreatedAt: time.Now(), Settings: s, Order: domain.Order{Number: 1, Name: "Олена Коваль", Phone: "+380000000000", Brief: b}, Variants: cs, Terms: domain.ProposalTerms{Language: lang, LeadTime: "4–6", Payment: "50% / 50%", ValidDays: 14}}
		html, err := renderProposal(rev)
		if err != nil {
			t.Fatal(err)
		}
		os.MkdirAll("../../../output/pdf", 0700)
		if err = os.WriteFile("../../../output/pdf/proposal-"+lang+".html", html, 0600); err != nil {
			t.Fatal(err)
		}
		j, _ := json.MarshalIndent(rev, "", "  ")
		os.WriteFile("../../../output/pdf/revision-"+lang+".json", j, 0600)
	}
}
