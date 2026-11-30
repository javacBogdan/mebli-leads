package domain

import "strings"

// Legacy catalogues are classified by their original IDs and units on read.
func PriceCategory(p Price) string {
	if p.Category != "" {
		return p.Category
	}
	switch {
	case p.ID == "back":
		return "back"
	case p.ID == "edge":
		return "edge"
	case p.ID == "processing":
		return "processing"
	case strings.HasPrefix(p.ID, "sliding-kit"):
		return "sliding"
	case p.Unit == "sheet":
		return "board"
	case p.Unit == "length":
		return "counter"
	case p.ID == "hinge":
		return "hinge"
	case p.Unit == "set":
		return "slide"
	default:
		return "work"
	}
}

func DefaultSettings() Settings {
	p := func(id, name, ru, unit string, cents, area, length int64, source string) Price {
		p := Price{ID: id, Name: name, NameRU: ru, Unit: unit, Cents: cents, AreaMM2: area, LengthMM: length, Source: source, Checked: "2026-10-28", Approximate: true}
		p.Category = PriceCategory(p)
		return p
	}
	s := Settings{Version: 1, Workshop: "Mebli Studio", WasteBP: 1500, MarkupBP: 3000, RangeBP: 2000}
	s.Prices = []Price{
		p("board", "ЛДСП Swiss Krono 8685 SM 18 мм", "ЛДСП Swiss Krono 8685 SM 18 мм", "sheet", 402576, 5796000, 0, "https://viyar.ua/ua/catalog/dsp/"),
		p("board-premium", "ЛДСП Egger F186 ST9 18 мм", "ЛДСП Egger F186 ST9 18 мм", "sheet", 667386, 5796000, 0, "https://viyar.ua/ua/catalog/dsp/"),
		p("back", "ХДФ білий WOODECO 3 мм", "ХДФ белый WOODECO 3 мм", "sheet", 135990, 5899500, 0, "https://viyar.ua/ua/catalog/dvp/"),
		p("edge", "Крайка ABS EGGER W1100 23×0,8", "Кромка ABS EGGER W1100 23×0,8", "m", 2336, 0, 0, "https://dask-centr.com.ua/abs-ua"),
		p("hinge", "Петля Blum 71B3550 + планка", "Петля Blum 71B3550 + планка", "pcs", 21500, 0, 0, "https://optovi4ok.in.ua/petli-blum/"),
		p("counter", "Стільниця Swiss Krono 1038 4100×600×38", "Столешница Swiss Krono 1038 4100×600×38", "length", 580560, 0, 4100, "https://viyar.ua/ua/catalog/stoleshnitsa_38_mm/"),
		p("counter-premium", "Стільниця EGGER F186 4100×600×38", "Столешница EGGER F186 4100×600×38", "length", 695040, 0, 4100, "https://viyar.ua/ua/catalog/stoleshnitsa_38_mm/"),
		p("assembly", "Збирання та монтаж тумби", "Сборка и монтаж тумбы", "pcs", 50000, 0, 0, "https://mebli-city.com.ua/zbirka-mebliv"),
		p("wardrobe-assembly", "Монтаж шафи", "Монтаж шкафа", "m", 75000, 0, 0, "https://mebli-city.com.ua/zbirka-mebliv"),
		p("processing", "Лінійне крайкування", "Линейное кромкование", "m", 6198, 0, 0, "https://viyar.ua/ua/catalog/pokleyka/"),
		p("slide", "Напрямні Smart 52505 450 мм, комплект", "Направляющие Smart 52505 450 мм, комплект", "set", 13896, 0, 0, "https://viyar.ua/ua//catalog/napravlyayushchie/"),
		p("slide-soft", "Напрямні Hettich Quadro 78151 500 мм, комплект", "Направляющие Hettich Quadro 78151 500 мм, комплект", "set", 83340, 0, 0, "https://viyar.ua/ua//catalog/napravlyayushchie/"),
		p("slide-premium", "Напрямні Hettich Actro 180456 450 мм, комплект", "Направляющие Hettich Actro 180456 450 мм, комплект", "set", 171402, 0, 0, "https://viyar.ua/ua/catalog/komplekt-napravlyayushchikh-actro-5d-l-450mm-polnogo-vydvizheniya-s-dovodchikom-40kg-v2-0/"),
		p("sliding-kit-2", "TopLine L: комплект на 2 двері, до 2300 мм", "TopLine L: комплект на 2 двери, до 2300 мм", "set", 1321860, 0, 0, "https://old.viyar.ua/ua/catalog/k_t_topline_l_v2_0_2_dveri_s_dovodchikami_na_zakryvanie_perednyaya_dver_sprava_50kg_18_30mm_l_2300mm/"),
		p("sliding-kit-3", "TopLine L: комплект на 3 двері, до 4000 мм", "TopLine L: комплект на 3 двери, до 4000 мм", "set", 2528130, 0, 0, "https://old.viyar.ua/ua/catalog/k_t_topline_l_v2_0_3_dveri_s_dovodchikami_v_obe_storony_50kg_18_30mm_l_4000mm/"),
	}
	s.Templates = []ModuleTemplate{
		{"base", "Нижня тумба", "Нижняя тумба", 600, 720, 560, 1, 2, 0},
		{"upper", "Навісна шафа", "Навесной шкаф", 600, 720, 320, 2, 2, 0},
		{"sink", "Тумба під мийку", "Тумба под мойку", 600, 720, 560, 0, 2, 0},
		{"drawers", "Блок шухляд", "Блок ящиков", 600, 720, 560, 0, 0, 3},
		{"tall", "Пенал", "Пенал", 600, 2100, 560, 4, 2, 0},
		{"corner", "Кутовий модуль", "Угловой модуль", 900, 720, 900, 1, 2, 0},
		{"wardrobe", "Секція шафи", "Секция шкафа", 800, 2400, 600, 4, 2, 0},
	}
	s.Packages = []Package{{"economy", "Економ", "Эконом", "board", "board", "hinge", "slide", "counter"}, {"standard", "Стандарт", "Стандарт", "board", "board-premium", "hinge", "slide-soft", "counter"}, {"premium", "Преміум", "Премиум", "board-premium", "board-premium", "hinge", "slide-premium", "counter-premium"}}
	return s
}
