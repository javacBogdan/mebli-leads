package domain

import (
	"errors"
	"fmt"
	"math/big"
	"strconv"
)

// All dimensions are integral millimetres and all money integral kopecks.
// Rational arithmetic preserves fractional sheet areas until each line is rounded.
func rounded(r *big.Rat) int64 {
	n, d := r.Num(), r.Denom()
	q, rem := new(big.Int), new(big.Int)
	q.QuoRem(n, d, rem)
	if new(big.Int).Mul(new(big.Int).Abs(rem), big.NewInt(2)).Cmp(d) >= 0 {
		if n.Sign() < 0 {
			q.Sub(q, big.NewInt(1))
		} else {
			q.Add(q, big.NewInt(1))
		}
	}
	return q.Int64()
}
func fraction(n, d int64) *big.Rat { return new(big.Rat).SetFrac64(n, d) }
func Percent(n, bp int64) int64 {
	return rounded(new(big.Rat).Mul(fraction(n, 1), fraction(bp, 10000)))
}

func Calculate(s Settings, v VariantInput) (Calculation, error) {
	c := Calculation{Input: v, Lines: []Line{}, WasteBP: s.WasteBP, MarkupBP: s.MarkupBP}
	if len(v.Modules) == 0 || len(v.Modules) > 100 {
		return c, errors.New("modules: 1..100")
	}
	if v.DeliveryCents < 0 || v.DeliveryCents > 100000000 || v.DiscountCents < 0 || v.DiscountCents > 100000000 {
		return c, errors.New("invalid delivery or discount")
	}
	prices := map[string]Price{}
	for _, p := range s.Prices {
		prices[p.ID] = p
	}
	if v.ID == "" {
		v.ID = v.Package.ID
	}
	var foundPackage bool
	for _, p := range s.Packages {
		if p.ID == v.ID {
			v.Package.ID = p.ID
			v.Package.Name = p.Name
			v.Package.NameRU = p.NameRU
			foundPackage = true
		}
	}
	if !foundPackage {
		return c, errors.New("invalid package")
	}
	for _, pair := range []struct{ id, unit string }{{v.Package.Board, "sheet"}, {v.Package.Facade, "sheet"}, {v.Package.Hinge, "pcs"}, {v.Package.Slide, "set"}, {v.Package.Counter, "length"}} {
		if p, ok := prices[pair.id]; ok && p.Unit != pair.unit {
			return c, fmt.Errorf("invalid price unit: %s", pair.id)
		}
	}
	for _, pair := range []struct{ id, category string }{{v.Package.Board, "board"}, {v.Package.Facade, "board"}, {v.Package.Hinge, "hinge"}, {v.Package.Slide, "slide"}, {v.Package.Counter, "counter"}} {
		if p, ok := prices[pair.id]; ok && PriceCategory(p) != pair.category {
			return c, fmt.Errorf("invalid price category: %s", pair.id)
		}
	}
	c.Input = v
	quantities := map[string]*big.Rat{}
	keys := []string{}
	add := func(id string, q *big.Rat) {
		if q.Sign() == 0 {
			return
		}
		if quantities[id] == nil {
			quantities[id] = new(big.Rat)
			keys = append(keys, id)
		}
		quantities[id].Add(quantities[id], q)
	}
	board := func(id string, area int64) {
		add(id, new(big.Rat).Mul(fraction(area, 1000000), fraction(10000+s.WasteBP, 10000)))
	}
	var slidingWidth, slidingDoors int64
	for _, m := range v.Modules {
		valid := false
		for _, t := range s.Templates {
			if t.ID == m.Template {
				valid = true
			}
		}
		if !valid || m.Width < 100 || m.Width > 3000 || m.Height < 100 || m.Height > 3200 || m.Depth < 100 || m.Depth > 1200 || m.Shelves < 0 || m.Shelves > 20 || m.Doors < 0 || m.Doors > 6 || m.Drawers < 0 || m.Drawers > 10 {
			return c, errors.New("invalid module dimensions or components")
		}
		w, h, d := m.Width, m.Height, m.Depth
		inner := w - 36
		board(v.Package.Board, 2*h*d+(2+m.Shelves)*inner*d)
		if m.Doors > 0 {
			board(v.Package.Facade, w*h)
		}
		board("back", w*h)
		edge := 2*h + 4*w + 2*m.Shelves*inner
		if m.Doors > 0 {
			edge += 2*h*m.Doors + 2*w
		}
		add("edge", fraction(edge, 1000))
		add("processing", fraction(edge, 1000))
		if m.Sliding {
			slidingWidth += w
			slidingDoors += m.Doors
		} else {
			hinges := int64(2)
			if h > 1200 {
				hinges = 3
			}
			if h > 2000 {
				hinges = 4
			}
			add(v.Package.Hinge, fraction(m.Doors*hinges, 1))
		}
		if m.Drawers > 0 {
			add(v.Package.Slide, fraction(m.Drawers, 1))
			board(v.Package.Board, m.Drawers*(2*d*150+2*inner*150+inner*d))
			board(v.Package.Facade, w*180*m.Drawers)
		}
		if m.Counter {
			add(v.Package.Counter, fraction(w, 1000))
		}
		if m.Template == "wardrobe" {
			add("wardrobe-assembly", fraction(w, 1000))
		} else {
			add("assembly", fraction(1, 1))
		}
	}
	if slidingWidth > 0 {
		if slidingWidth <= 2300 && slidingDoors == 2 {
			add("sliding-kit-2", fraction(1, 1))
		} else if slidingWidth <= 4000 && slidingDoors == 3 {
			add("sliding-kit-3", fraction(1, 1))
		} else {
			return c, errors.New("sliding doors: use 2 doors up to 2300 mm or 3 doors up to 4000 mm")
		}
	}
	for _, id := range keys {
		p, ok := prices[id]
		if !ok || p.Cents <= 0 {
			return c, fmt.Errorf("missing price: %s", id)
		}
		q := quantities[id]
		unit := p.Unit
		rate := fraction(p.Cents, 1)
		if p.Unit == "sheet" {
			if p.AreaMM2 <= 0 {
				return c, fmt.Errorf("missing sheet dimensions: %s", id)
			}
			rate.Mul(rate, fraction(1000000, p.AreaMM2))
			unit = "m2"
		}
		if p.Unit == "length" {
			if p.LengthMM <= 0 {
				return c, fmt.Errorf("missing length: %s", id)
			}
			rate.Mul(rate, fraction(1000, p.LengthMM))
			unit = "m"
		}
		total := rounded(new(big.Rat).Mul(rate, q))
		c.Lines = append(c.Lines, Line{p.Name, p.NameRU, unit, q.FloatString(4), rounded(rate), total, id})
		c.CostCents += total
	}
	if len(v.Adjustments) > 20 {
		return c, errors.New("too many adjustments")
	}
	for _, a := range v.Adjustments {
		if a.Label == "" || a.Reason == "" || len(a.Reason) > 1000 || a.Cents > 100000000 || a.Cents < -100000000 {
			return c, errors.New("adjustment requires label, bounded amount and reason")
		}
		c.Lines = append(c.Lines, Line{a.Label, a.Label, "pcs", "1", a.Cents, a.Cents, "manual"})
		c.CostCents += a.Cents
	}
	if c.CostCents < 0 {
		return c, errors.New("negative cost")
	}
	c.MarkupCents = Percent(c.CostCents, s.MarkupBP)
	c.TotalCents = c.CostCents + c.MarkupCents + v.DeliveryCents - v.DiscountCents
	if c.TotalCents < 0 {
		return c, errors.New("discount exceeds price")
	}
	return c, nil
}

func BuildModules(s Settings, b Brief) ([]Module, error) {
	if (b.Kind != "kitchen" && b.Kind != "wardrobe") || b.Width < 600 || b.Width > 12000 || b.Height < 600 || b.Height > 3000 || b.Depth < 300 || b.Depth > 900 || b.Drawers < 0 || b.Drawers > 12 || b.Tall < 0 || b.Tall > 4 || b.Shelves < 0 || b.Shelves > 20 {
		return nil, errors.New("unsupported dimensions")
	}
	modules := []Module{}
	seq := 0
	appendModule := func(id string, w int64) {
		for _, t := range s.Templates {
			if t.ID == id {
				seq++
				modules = append(modules, Module{ID: strconv.Itoa(seq), Template: id, Width: w, Height: t.Height, Depth: t.Depth, Shelves: t.Shelves, Doors: t.Doors, Drawers: t.Drawers, Counter: id == "base" || id == "sink" || id == "drawers" || id == "corner"})
			}
		}
	}
	if b.Kind == "wardrobe" {
		count := (b.Width + 899) / 900
		if b.DoorType == "sliding" {
			if b.Width < 1000 || b.Width > 4000 {
				return nil, errors.New("unsupported sliding width")
			}
			count = 2
			if b.Width > 2300 {
				count = 3
			}
		}
		remaining := b.Width
		for i := int64(0); i < count; i++ {
			w := remaining / (count - i)
			appendModule("wardrobe", w)
			m := &modules[len(modules)-1]
			m.Height = b.Height
			m.Depth = b.Depth
			m.Shelves = b.Shelves
			m.Sliding = b.DoorType == "sliding"
			if m.Sliding {
				m.Doors = 1
			}
			remaining -= w
		}
		if b.Drawers > 0 {
			modules[0].Drawers = b.Drawers
		}
		return modules, nil
	}
	if b.Layout != "straight" && b.Layout != "l" {
		return nil, errors.New("unsupported layout")
	}
	lengths := []int64{b.Width}
	if b.Layout == "l" {
		if b.Side < 1500 || b.Side > 6000 || b.Width < 1500 {
			return nil, errors.New("unsupported corner")
		}
		appendModule("corner", 900)
		lengths = []int64{b.Width - 900, b.Side - 900}
	}
	sinkUsed := false
	for _, length := range lengths {
		if length < 300 {
			return nil, errors.New("unsupported row")
		}
		count := (length + 799) / 800
		remaining := length
		for i := int64(0); i < count; i++ {
			w := remaining / (count - i)
			id := "base"
			if !sinkUsed {
				id = "sink"
				sinkUsed = true
			}
			appendModule(id, w)
			modules[len(modules)-1].Depth = b.Depth
			remaining -= w
			if b.Upper {
				appendModule("upper", w)
			}
		}
	}
	for i := int64(0); i < b.Tall; i++ {
		replaced := false
		for j := len(modules) - 1; j >= 0; j-- {
			if modules[j].Template == "base" {
				old := modules[j]
				modules[j].Template = "tall"
				modules[j].Height = 2100
				modules[j].Shelves = 4
				modules[j].Counter = false
				for k := len(modules) - 1; k >= 0; k-- {
					if modules[k].Template == "upper" && modules[k].Width == old.Width {
						modules = append(modules[:k], modules[k+1:]...)
						break
					}
				}
				replaced = true
				break
			}
		}
		if !replaced {
			return nil, errors.New("not enough space for tall units")
		}
	}
	if b.Drawers > 0 {
		found := false
		for i := range modules {
			if modules[i].Template == "base" {
				modules[i].Template = "drawers"
				modules[i].Drawers = b.Drawers
				modules[i].Doors = 0
				modules[i].Shelves = 0
				found = true
				break
			}
		}
		if !found {
			return nil, errors.New("not enough space for drawers")
		}
	}
	return modules, nil
}

func MakeEstimate(s Settings, b Brief) (Estimate, []Calculation, error) {
	e := Estimate{Assumptions: []string{}, AssumptionsRU: []string{}}
	mods, err := BuildModules(s, b)
	if err != nil {
		return e, nil, nil
	}
	calcs := []Calculation{}
	for _, p := range s.Packages {
		c, err := Calculate(s, VariantInput{ID: p.ID, Modules: mods, Package: p, Adjustments: []Adjustment{}})
		if err != nil {
			return e, nil, err
		}
		calcs = append(calcs, c)
	}
	if len(calcs) == 0 {
		return e, nil, errors.New("no packages")
	}
	chosen := calcs[0]
	for _, c := range calcs {
		if c.Input.ID == b.Tier {
			chosen = c
		}
	}
	e.Supported = true
	e.MinCents = chosen.TotalCents - Percent(chosen.TotalCents, s.RangeBP)
	e.MaxCents = chosen.TotalCents + Percent(chosen.TotalCents, s.RangeBP)
	e.Assumptions = []string{"Типова комплектація за вашими розмірами", "Матеріали, фурнітура, збирання та монтаж включені", "Доставка й техніка не включені; ціна уточнюється після заміру"}
	e.AssumptionsRU = []string{"Типовая комплектация по вашим размерам", "Материалы, фурнитура, сборка и монтаж включены", "Доставка и техника не включены; цена уточняется после замера"}
	return e, calcs, nil
}
