package domain

import (
	"reflect"
	"strings"
	"testing"
)

func fixtureSettings() Settings {
	s := DefaultSettings()
	for i := range s.Prices {
		p := &s.Prices[i]
		switch p.ID {
		case "board", "board-premium":
			p.Cents = 100000
			p.AreaMM2 = 1000000
		case "back":
			p.Cents = 10000
			p.AreaMM2 = 1000000
		case "edge":
			p.Cents = 1000
		case "processing":
			p.Cents = 2000
		case "hinge":
			p.Cents = 1000
		case "counter":
			p.Cents = 100000
			p.LengthMM = 1000
		case "assembly":
			p.Cents = 50000
		case "wardrobe-assembly":
			p.Cents = 75000
		}
	}
	return s
}
func TestKitchenManuallyVerified(t *testing.T) {
	s := fixtureSettings()
	v := VariantInput{ID: "economy", Package: s.Packages[0], Modules: []Module{{ID: "1", Template: "base", Width: 600, Height: 720, Depth: 560, Shelves: 1, Doors: 2, Counter: true}}, DeliveryCents: 10000, DiscountCents: 5000}
	c, err := Calculate(s, v)
	if err != nil {
		t.Fatal(err)
	}
	// Independently worked example: boards 2.513808 m² * 1000 UAH,
	// back .4968 m² *100, edge 9.048m *10, processing *20,
	// four hinges *10, counter .6m *1000, assembly 500 UAH.
	want := map[string]int64{"board": 251381, "back": 4968, "edge": 9048, "processing": 18096, "hinge": 4000, "counter": 60000, "assembly": 50000}
	got := map[string]int64{}
	for _, l := range c.Lines {
		got[l.PriceID] = l.TotalCents
	}
	if !reflect.DeepEqual(want, got) {
		t.Fatalf("lines: got %v want %v", got, want)
	}
	if c.CostCents != 397493 || c.MarkupCents != 119248 || c.TotalCents != 521741 {
		t.Fatalf("unexpected totals: %+v", c)
	}
}
func TestWardrobeManuallyVerified(t *testing.T) {
	s := fixtureSettings()
	c, err := Calculate(s, VariantInput{Package: s.Packages[0], Modules: []Module{{ID: "1", Template: "wardrobe", Width: 800, Height: 2400, Depth: 600, Shelves: 4, Doors: 2}}})
	if err != nil {
		t.Fatal(err)
	}
	if c.CostCents != 1034312 || c.TotalCents != 1344606 {
		t.Fatalf("unexpected wardrobe totals: cost=%d price=%d", c.CostCents, c.TotalCents)
	}
}
func TestMissingPriceIsError(t *testing.T) {
	s := fixtureSettings()
	s.Packages[0].Board = "missing"
	_, err := Calculate(s, VariantInput{Package: s.Packages[0], Modules: []Module{{Template: "base", Width: 600, Height: 720, Depth: 560}}})
	if err == nil || !strings.Contains(err.Error(), "missing price") {
		t.Fatal("missing material was not rejected")
	}
}
func TestEstimateBudgetIndependentAndUnsupported(t *testing.T) {
	s := DefaultSettings()
	b := Brief{Kind: "kitchen", Layout: "straight", Width: 3000, Height: 2400, Depth: 560, Upper: true, Tier: "standard"}
	a, _, err := MakeEstimate(s, b)
	if err != nil || !a.Supported {
		t.Fatal(a, err)
	}
	b.BudgetCents = 99999999
	other, _, err := MakeEstimate(s, b)
	if err != nil || !reflect.DeepEqual(a, other) {
		t.Fatal("budget changed estimate")
	}
	b.Width = 99999
	e, _, err := MakeEstimate(s, b)
	if err != nil || e.Supported || e.MaxCents != 0 {
		t.Fatal("unsupported request got a price")
	}
}
func TestAllSupportedConfigurations(t *testing.T) {
	for _, b := range []Brief{{Kind: "kitchen", Layout: "straight", Width: 3000, Height: 2400, Depth: 560, Upper: true, Drawers: 3, Tall: 1}, {Kind: "kitchen", Layout: "l", Width: 3000, Side: 2200, Height: 2400, Depth: 560, Upper: true, Drawers: 3}, {Kind: "wardrobe", DoorType: "hinged", Width: 2400, Height: 2500, Depth: 600, Shelves: 4, Drawers: 3}, {Kind: "wardrobe", DoorType: "sliding", Width: 2200, Height: 2500, Depth: 600, Shelves: 4}, {Kind: "wardrobe", DoorType: "sliding", Width: 3200, Height: 2500, Depth: 600, Shelves: 4}} {
		e, cs, err := MakeEstimate(DefaultSettings(), b)
		if err != nil || !e.Supported || len(cs) != 3 {
			t.Fatalf("%+v: %v", b, err)
		}
		if cs[0].TotalCents > cs[1].TotalCents || cs[1].TotalCents > cs[2].TotalCents {
			t.Fatal("tiers out of order")
		}
	}
}
func TestDiscountAndManualValidation(t *testing.T) {
	s := DefaultSettings()
	mods, _ := BuildModules(s, Brief{Kind: "kitchen", Layout: "straight", Width: 600, Height: 2400, Depth: 560})
	v := VariantInput{Package: s.Packages[0], Modules: mods, DiscountCents: 99999999}
	if _, err := Calculate(s, v); err == nil {
		t.Fatal("negative final price accepted")
	}
	v.DiscountCents = 0
	v.Adjustments = []Adjustment{{Label: "Extra", Cents: 100}}
	if _, err := Calculate(s, v); err == nil {
		t.Fatal("unexplained correction accepted")
	}
}
func TestRoundingHalfAwayFromZero(t *testing.T) {
	for _, tc := range []struct{ n, bp, w int64 }{{1, 5000, 1}, {-1, 5000, -1}, {5, 3000, 2}, {100001, 1500, 15000}} {
		if got := Percent(tc.n, tc.bp); got != tc.w {
			t.Fatalf("got %d want %d", got, tc.w)
		}
	}
}

func TestPriceCategoryCannotBeConfused(t *testing.T) {
	for _, field := range []string{"board", "hinge", "slide"} {
		s := DefaultSettings()
		p := s.Packages[0]
		switch field {
		case "board":
			p.Board = "back"
		case "hinge":
			p.Hinge = "assembly"
		case "slide":
			p.Slide = "sliding-kit-2"
		}
		_, err := Calculate(s, VariantInput{ID: p.ID, Package: p, Modules: []Module{{Template: "base", Width: 600, Height: 720, Depth: 560, Doors: 2}}})
		if err == nil || !strings.Contains(err.Error(), "category") {
			t.Fatalf("%s category was not enforced: %v", field, err)
		}
	}
}
