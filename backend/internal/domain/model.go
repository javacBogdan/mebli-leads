package domain

import "time"

type User struct {
	ID     string `json:"id"`
	Name   string `json:"name"`
	Email  string `json:"email"`
	Role   string `json:"role"`
	Active bool   `json:"active"`
}
type Price struct {
	Category    string `json:"category"`
	ID          string `json:"id"`
	Name        string `json:"name"`
	NameRU      string `json:"nameRU"`
	Unit        string `json:"unit"`
	Cents       int64  `json:"cents"`
	AreaMM2     int64  `json:"areaMM2"`
	LengthMM    int64  `json:"lengthMM"`
	Source      string `json:"source"`
	Checked     string `json:"checked"`
	Approximate bool   `json:"approximate"`
}
type ModuleTemplate struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	NameRU  string `json:"nameRU"`
	Width   int64  `json:"width"`
	Height  int64  `json:"height"`
	Depth   int64  `json:"depth"`
	Shelves int64  `json:"shelves"`
	Doors   int64  `json:"doors"`
	Drawers int64  `json:"drawers"`
}
type Package struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	NameRU  string `json:"nameRU"`
	Board   string `json:"board"`
	Facade  string `json:"facade"`
	Hinge   string `json:"hinge"`
	Slide   string `json:"slide"`
	Counter string `json:"counter"`
}
type Settings struct {
	Version         int              `json:"version"`
	Workshop        string           `json:"workshop"`
	Phone           string           `json:"phone"`
	Email           string           `json:"email"`
	Address         string           `json:"address"`
	Details         string           `json:"details"`
	WasteBP         int64            `json:"wasteBP"`
	MarkupBP        int64            `json:"markupBP"`
	RangeBP         int64            `json:"rangeBP"`
	Prices          []Price          `json:"prices"`
	Templates       []ModuleTemplate `json:"templates"`
	Packages        []Package        `json:"packages"`
	TelegramChat    string           `json:"telegramChat"`
	TelegramEnabled bool             `json:"telegramEnabled"`
}
type Brief struct {
	Kind        string `json:"kind"`
	Layout      string `json:"layout"`
	Width       int64  `json:"width"`
	Side        int64  `json:"side"`
	Height      int64  `json:"height"`
	Depth       int64  `json:"depth"`
	Upper       bool   `json:"upper"`
	Tall        int64  `json:"tall"`
	Drawers     int64  `json:"drawers"`
	Shelves     int64  `json:"shelves"`
	DoorType    string `json:"doorType"`
	Tier        string `json:"tier"`
	BudgetCents int64  `json:"budgetCents"`
	Notes       string `json:"notes"`
}
type LeadInput struct {
	Name      string `json:"name"`
	Phone     string `json:"phone"`
	Email     string `json:"email"`
	Language  string `json:"language"`
	Brief     Brief  `json:"brief"`
	RequestID string `json:"requestId"`
}
type Module struct {
	ID       string `json:"id"`
	Template string `json:"template"`
	Width    int64  `json:"width"`
	Height   int64  `json:"height"`
	Depth    int64  `json:"depth"`
	Shelves  int64  `json:"shelves"`
	Doors    int64  `json:"doors"`
	Drawers  int64  `json:"drawers"`
	Sliding  bool   `json:"sliding"`
	Counter  bool   `json:"counter"`
}
type Adjustment struct {
	Label  string `json:"label"`
	Cents  int64  `json:"cents"`
	Reason string `json:"reason"`
}
type VariantInput struct {
	ID            string       `json:"id"`
	Modules       []Module     `json:"modules"`
	Package       Package      `json:"package"`
	DeliveryCents int64        `json:"deliveryCents"`
	DiscountCents int64        `json:"discountCents"`
	Adjustments   []Adjustment `json:"adjustments"`
}
type Line struct {
	Label      string `json:"label"`
	LabelRU    string `json:"labelRU"`
	Unit       string `json:"unit"`
	Quantity   string `json:"quantity"`
	UnitCents  int64  `json:"unitCents"`
	TotalCents int64  `json:"totalCents"`
	PriceID    string `json:"priceId"`
}
type Calculation struct {
	Input       VariantInput `json:"input"`
	Lines       []Line       `json:"lines"`
	CostCents   int64        `json:"costCents"`
	MarkupCents int64        `json:"markupCents"`
	TotalCents  int64        `json:"totalCents"`
	WasteBP     int64        `json:"wasteBP"`
	MarkupBP    int64        `json:"markupBP"`
}
type Estimate struct {
	Supported     bool     `json:"supported"`
	MinCents      int64    `json:"minCents"`
	MaxCents      int64    `json:"maxCents"`
	Assumptions   []string `json:"assumptions"`
	AssumptionsRU []string `json:"assumptionsRU"`
}
type Event struct {
	At     time.Time `json:"at"`
	Actor  string    `json:"actor"`
	Text   string    `json:"text"`
	TextRU string    `json:"textRU"`
}
type Photo struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	MIME string `json:"mime"`
}
type Order struct {
	Demo      bool          `json:"demo,omitempty"`
	ID        string        `json:"id"`
	Number    int64         `json:"number"`
	Version   int           `json:"version"`
	Name      string        `json:"name"`
	Phone     string        `json:"phone"`
	Email     string        `json:"email"`
	Language  string        `json:"language"`
	Brief     Brief         `json:"brief"`
	Estimate  Estimate      `json:"estimate"`
	Status    string        `json:"status"`
	Assignee  string        `json:"assignee"`
	CreatedAt time.Time     `json:"createdAt"`
	UpdatedAt time.Time     `json:"updatedAt"`
	Events    []Event       `json:"events"`
	Photos    []Photo       `json:"photos"`
	Revision  int           `json:"revision"`
	Variants  []Calculation `json:"variants"`
}
type ProposalTerms struct {
	Language  string `json:"language"`
	LeadTime  string `json:"leadTime"`
	Payment   string `json:"payment"`
	ValidDays int    `json:"validDays"`
	Note      string `json:"note"`
}
type Revision struct {
	ID             string        `json:"id"`
	Number         int           `json:"number"`
	OrderID        string        `json:"orderId"`
	CreatedAt      time.Time     `json:"createdAt"`
	Actor          string        `json:"actor"`
	FormulaVersion string        `json:"formulaVersion"`
	Settings       Settings      `json:"settings"`
	Order          Order         `json:"order"`
	Variants       []Calculation `json:"variants"`
	Terms          ProposalTerms `json:"terms"`
}
