package app

import (
	"encoding/json"
	"mebli/backend/internal/domain"
	"net/http"
	"net/url"
	"strings"
)

func (a *App) getSettings(w http.ResponseWriter, r *http.Request) {
	s, err := a.Settings(r.Context())
	if err != nil {
		a.internal(w, err)
		return
	}
	jsonResponse(w, 200, map[string]any{"settings": s, "telegramConfigured": a.BotToken != ""})
}
func validateSettings(s domain.Settings) bool {
	if s.Workshop == "" || len(s.Workshop) > 150 || len(s.Phone) > 100 || len(s.Email) > 200 || len(s.Address) > 500 || len(s.Details) > 2000 || len(s.TelegramChat) > 50 || s.WasteBP < 0 || s.WasteBP > 10000 || s.MarkupBP < 0 || s.MarkupBP > 50000 || s.RangeBP < 0 || s.RangeBP > 9000 || len(s.Prices) > 5000 || len(s.Packages) != 3 {
		return false
	}
	ids := map[string]bool{}
	units := map[string]string{}
	categories := map[string]string{}
	for _, p := range s.Prices {
		if p.ID == "" || ids[p.ID] || len(p.ID) > 80 || p.Name == "" || len(p.Name) > 300 || len(p.NameRU) > 300 || p.Cents <= 0 || p.Cents > 100000000 || p.AreaMM2 < 0 || p.AreaMM2 > 100000000 || p.LengthMM < 0 || p.LengthMM > 20000 {
			return false
		}
		ids[p.ID] = true
		units[p.ID] = p.Unit
		categories[p.ID] = domain.PriceCategory(p)
		wantUnits := map[string]string{"board": "sheet", "back": "sheet", "counter": "length", "hinge": "pcs", "slide": "set", "sliding": "set", "edge": "m", "processing": "m"}
		if u, ok := wantUnits[categories[p.ID]]; ok {
			if u != p.Unit {
				return false
			}
		} else if categories[p.ID] != "work" {
			return false
		}
		if p.Unit != "sheet" && p.Unit != "length" && p.Unit != "m" && p.Unit != "pcs" && p.Unit != "set" {
			return false
		}
		if p.Unit == "sheet" && p.AreaMM2 == 0 || p.Unit == "length" && p.LengthMM == 0 {
			return false
		}
		u, e := url.Parse(p.Source)
		if e != nil || p.Source != "" && (u.Scheme != "https" || u.Host == "") {
			return false
		}
	}
	packageIDs := map[string]bool{}
	for _, p := range s.Packages {
		if p.ID != "economy" && p.ID != "standard" && p.ID != "premium" {
			return false
		}
		if packageIDs[p.ID] {
			return false
		}
		packageIDs[p.ID] = true
		for _, id := range []string{p.Board, p.Facade, p.Hinge, p.Slide, p.Counter} {
			if !ids[id] {
				return false
			}
		}
		if units[p.Board] != "sheet" || units[p.Facade] != "sheet" || units[p.Hinge] != "pcs" || units[p.Slide] != "set" || units[p.Counter] != "length" {
			return false
		}
		if categories[p.Board] != "board" || categories[p.Facade] != "board" || categories[p.Hinge] != "hinge" || categories[p.Slide] != "slide" || categories[p.Counter] != "counter" {
			return false
		}
	}
	for _, pair := range []struct{ id, unit string }{{"back", "sheet"}, {"edge", "m"}, {"processing", "m"}, {"assembly", "pcs"}, {"wardrobe-assembly", "m"}, {"sliding-kit-2", "set"}, {"sliding-kit-3", "set"}} {
		if units[pair.id] != pair.unit {
			return false
		}
	}
	templates := map[string]bool{}
	for _, t := range s.Templates {
		if templates[t.ID] || t.Width < 100 || t.Width > 3000 || t.Height < 100 || t.Height > 3200 || t.Depth < 100 || t.Depth > 1200 || t.Shelves < 0 || t.Shelves > 20 || t.Doors < 0 || t.Doors > 6 || t.Drawers < 0 || t.Drawers > 10 || len(t.Name) > 200 || len(t.NameRU) > 200 {
			return false
		}
		templates[t.ID] = true
	}
	for _, id := range []string{"base", "upper", "sink", "drawers", "tall", "corner", "wardrobe"} {
		if !templates[id] {
			return false
		}
	}
	if s.TelegramEnabled && strings.TrimSpace(s.TelegramChat) == "" {
		return false
	}
	return true
}
func (a *App) putSettings(w http.ResponseWriter, r *http.Request) {
	var s domain.Settings
	if !decode(w, r, &s) {
		return
	}
	if !validateSettings(s) {
		fail(w, 400, "invalid_settings")
		return
	}
	version := s.Version
	s.Version++
	b, _ := json.Marshal(s)
	res, err := a.DB.Exec(r.Context(), "UPDATE settings SET version=$1,data=$2 WHERE id=1 AND version=$3", s.Version, b, version)
	if err != nil {
		a.internal(w, err)
		return
	}
	if res.RowsAffected() == 0 {
		fail(w, 409, "conflict")
		return
	}
	jsonResponse(w, 200, s)
}
