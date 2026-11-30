import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ImagePlus,
  Leaf,
  Phone,
  ShieldCheck,
  X,
} from "lucide-react";
import { useApp, errorText } from "../../app/context";
import { api, money, navigate, numberLabel } from "../../shared/api";
import type { Brief, Estimate, LeadInput, Order } from "../../shared/types";
import { Brand, CheckField, Field, Language } from "../../shared/ui";
import { InteriorPhoto as FurnitureScene } from "../../shared/InteriorPhoto";

export const defaultBrief: Brief = {
  kind: "kitchen",
  layout: "straight",
  width: 3000,
  side: 2000,
  height: 2400,
  depth: 560,
  upper: true,
  tall: 0,
  drawers: 0,
  shelves: 4,
  doorType: "hinged",
  tier: "standard",
  budgetCents: 0,
  notes: "",
};
export default function Intake({ manual = false }: { manual?: boolean }) {
  const { lang, t, notify, refresh } = useApp();
  const [workshop, setWorkshop] = useState<{workshop: string; address: string; email: string} | null>(null);
  useEffect(() => { api<{workshop: string; address: string; email: string}>("/public/config").then(setWorkshop).catch(() => {}); }, []);
  const [step, setStep] = useState(0);
  const [furthestStep, setFurthestStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [photos, setPhotos] = useState<File[]>([]);
  const [result, setResult] = useState<{
    number: number;
    estimate: Estimate;
  } | null>(null);
  const [input, setInput] = useState<LeadInput>({
    name: "",
    phone: "",
    email: "",
    language: lang,
    brief: { ...defaultBrief },
    requestId: crypto.randomUUID(),
  });
  const b = input.brief;
  function brief(p: Partial<Brief>) {
    setInput((v) => ({ ...v, brief: { ...v.brief, ...p } }));
  }
  const steps = [
    t("Ваші меблі", "Ваша мебель"),
    t("Розміри", "Размеры"),
    t("Комплектація", "Комплектация"),
    t("Контакти", "Контакты"),
  ];
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (step < 3) {
      setFurthestStep(Math.max(furthestStep, step + 1));
      setStep(step + 1);
      return;
    }
    setBusy(true);
    try {
      const form = new FormData();
      form.append("payload", JSON.stringify({ ...input, language: lang }));
      photos.forEach((f) => form.append("photos", f));
      const out = await api<Order | { number: number; estimate: Estimate }>(
        manual ? "/orders" : "/public/leads",
        { method: "POST", body: form },
      );
      if (manual && "id" in out) {
        await refresh();
        notify(t("Заявку створено", "Заявка создана"));
        navigate("/orders/" + out.id);
      } else setResult(out);
    } catch (e) {
      setError(errorText(e, lang));
    } finally {
      setBusy(false);
    }
  }
  const fieldNumber = (
    key: keyof Brief,
    label: string,
    min: number,
    max: number,
  ) => (
    <Field label={label}>
      <input
        required
        type="number"
        min={min}
        max={max}
        step="1"
        value={String(b[key])}
        onChange={(e) => brief({ [key]: Number(e.target.value) })}
      />
    </Field>
  );
  const content = result ? (
    <div className="intake-result">
      <div className="success-icon">
        <CheckCircle2 size={36} />
      </div>
      <span className="eyebrow">
        {numberLabel(result.number)} · {t("ЗАЯВКУ ПРИЙНЯТО", "ЗАЯВКА ПРИНЯТА")}
      </span>
      <h1>
        {t("Ваш простір починається тут", "Ваше пространство начинается здесь")}
      </h1>
      {result.estimate.supported ? (
        <>
          <p>
            {t(
              "Приблизна вартість вашої комплектації",
              "Примерная стоимость вашей комплектации",
            )}
          </p>
          <div className="estimate-range">
            {money(result.estimate.minCents, lang)} —{" "}
            {money(result.estimate.maxCents, lang)}
          </div>
          <ul className="assumptions">
            {(lang === "uk"
              ? result.estimate.assumptions
              : result.estimate.assumptionsRU
            ).map((s) => (
              <li key={s}>
                <Check size={16} />
                {s}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p>
          {t(
            "Ця конфігурація потребує індивідуального розрахунку. Менеджер уточнить деталі та підготує пропозицію.",
            "Эта конфигурация требует индивидуального расчёта. Менеджер уточнит детали и подготовит предложение.",
          )}
        </p>
      )}
      <div className="notice">
        <Phone size={20} />
        <span>
          {t(
            "Ми зв’яжемося з вами, уточнимо деталі та підготуємо варіанти.",
            "Мы свяжемся с вами, уточним детали и подготовим варианты.",
          )}
        </span>
      </div>
      <a
        href="#/request"
        className="text-link"
        onClick={() => {
          setResult(null);
          setStep(0);
          setFurthestStep(0);
          setInput({ ...input, requestId: crypto.randomUUID() });
          setPhotos([]);
        }}
      >
        {t("Створити ще одну заявку", "Создать ещё одну заявку")}
        <ArrowRight size={16} />
      </a>
    </div>
  ) : (
    <>
      <div className="section-kicker">
        <span className="tiny-square" />
        {manual
          ? t("НОВА ЗАЯВКА", "НОВАЯ ЗАЯВКА")
          : t("МЕБЛІ НА ЗАМОВЛЕННЯ", "МЕБЕЛЬ НА ЗАКАЗ")}
      </div>
      <h1>
        {manual
          ? t(
              "Новий простір. Новий проєкт.",
              "Новое пространство. Новый проект.",
            )
          : t("Меблі під ваше життя.", "Мебель под вашу жизнь.")}
      </h1>
      <p className="intro">
        {t(
          "Кілька деталей — і ми підготуємо розрахунок саме для вас.",
          "Несколько деталей — и мы подготовим расчёт именно для вас.",
        )}
      </p>
      <div className="form-step-caption">
        <span>
          {t("Крок", "Шаг")} {step + 1} {t("із", "из")} {steps.length}
        </span>
        <span>{t("Приблизно 3 хвилини", "Примерно 3 минуты")}</span>
      </div>
      <nav
        className="form-progress"
        aria-label={t("Кроки заявки", "Шаги заявки")}
      >
        {steps.map((s, i) => (
          <button
            type="button"
            key={s}
            disabled={i > furthestStep || busy}
            aria-current={i === step ? "step" : undefined}
            className={
              (i <= furthestStep ? "active " : "") +
              (i === step ? "current" : "")
            }
            onClick={() => {
              if (i <= furthestStep) {
                setError("");
                setStep(i);
              }
            }}
          >
            <span>
              {i < step ? <Check size={13} /> : String(i + 1).padStart(2, "0")}
            </span>
            <small>{s}</small>
          </button>
        ))}
      </nav>
      <form onSubmit={submit} className="intake-form">
        {step === 0 && (
          <>
            <h2>{t("Що створюємо?", "Что создаём?")}</h2>
            <div className="choice-grid">
              <button
                type="button"
                className={
                  "furniture-choice " + (b.kind === "kitchen" ? "chosen" : "")
                }
                aria-pressed={b.kind === "kitchen"}
                onClick={() => brief({ kind: "kitchen", depth: 560 })}
              >
                <FurnitureScene eager />
                <span className="choice-check" aria-hidden="true">
                  {b.kind === "kitchen" ? <Check size={16} /> : null}
                </span>
                <strong>{t("Кухня", "Кухня")}</strong>
                <small>
                  {t(
                    "Місце для ваших щоденних історій",
                    "Место для ваших ежедневных историй",
                  )}
                </small>
              </button>
              <button
                type="button"
                className={
                  "furniture-choice " + (b.kind === "wardrobe" ? "chosen" : "")
                }
                aria-pressed={b.kind === "wardrobe"}
                onClick={() => brief({ kind: "wardrobe", depth: 600 })}
              >
                <FurnitureScene wardrobe eager />
                <span className="choice-check" aria-hidden="true">
                  {b.kind === "wardrobe" ? <Check size={16} /> : null}
                </span>
                <strong>{t("Шафа", "Шкаф")}</strong>
                <small>
                  {t(
                    "Порядок, продуманий до дрібниць",
                    "Порядок, продуманный до мелочей",
                  )}
                </small>
              </button>
            </div>
          </>
        )}
        {step === 1 && (
          <>
            <h2>
              {t("Орієнтуємося у просторі", "Ориентируемся в пространстве")}
            </h2>
            {b.kind === "kitchen" ? (
              <Field label={t("Планування", "Планировка")}>
                <select
                  value={b.layout}
                  onChange={(e) => brief({ layout: e.target.value })}
                >
                  <option value="straight">
                    {t("Пряма кухня", "Прямая кухня")}
                  </option>
                  <option value="l">
                    {t("Г-подібна кухня", "Г-образная кухня")}
                  </option>
                </select>
              </Field>
            ) : (
              <Field label={t("Тип дверей", "Тип дверей")}>
                <select
                  value={b.doorType}
                  onChange={(e) => brief({ doorType: e.target.value })}
                >
                  <option value="hinged">{t("Розпашні", "Распашные")}</option>
                  <option value="sliding">
                    {t("Розсувні / купе", "Раздвижные / купе")}
                  </option>
                </select>
              </Field>
            )}
            <div className="form-grid">
              {fieldNumber(
                "width",
                t("Ширина / довжина, мм", "Ширина / длина, мм"),
                100,
                20000,
              )}
              {b.kind === "kitchen" &&
                b.layout === "l" &&
                fieldNumber(
                  "side",
                  t("Друга сторона, мм", "Вторая сторона, мм"),
                  100,
                  20000,
                )}
              {fieldNumber(
                "height",
                t("Загальна висота, мм", "Общая высота, мм"),
                100,
                4000,
              )}
              {fieldNumber("depth", t("Глибина, мм", "Глубина, мм"), 100, 1500)}
            </div>
            <div className="notice">
              {t(
                "Достатньо приблизних розмірів. Перед виготовленням їх уточнить майстер.",
                "Достаточно примерных размеров. Перед изготовлением их уточнит мастер.",
              )}
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <h2>{t("Деталі мають значення", "Детали имеют значение")}</h2>
            <fieldset className="material-options">
              <legend>
                {t("Рівень комплектації", "Уровень комплектации")}
              </legend>
              <div className="material-cards">
                {[
                  {
                    id: "economy",
                    name: t("Економ", "Эконом"),
                    description: t("Практична ЛДСП", "Практичная ЛДСП"),
                  },
                  {
                    id: "standard",
                    name: t("Стандарт", "Стандарт"),
                    description: t("Фасади Egger", "Фасады Egger"),
                  },
                  {
                    id: "premium",
                    name: t("Преміум", "Премиум"),
                    description: t(
                      "Покращені механізми",
                      "Улучшенные механизмы",
                    ),
                  },
                ].map((option) => (
                  <label
                    key={option.id}
                    className={`material-card ${option.id} ${b.tier === option.id ? "selected" : ""}`}
                  >
                    <input
                      type="radio"
                      name="tier"
                      value={option.id}
                      checked={b.tier === option.id}
                      onChange={() => brief({ tier: option.id })}
                    />
                    <span className="material-swatches" aria-hidden="true">
                      <i />
                      <i />
                      <i />
                    </span>
                    <strong>{option.name}</strong>
                    <span>{option.description}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="form-grid">
              {fieldNumber(
                "drawers",
                t("Кількість шухляд", "Количество ящиков"),
                0,
                10,
              )}
              {b.kind === "kitchen"
                ? fieldNumber(
                    "tall",
                    t("Кількість пеналів", "Количество пеналов"),
                    0,
                    4,
                  )
                : fieldNumber(
                    "shelves",
                    t("Полиць у секції", "Полок в секции"),
                    0,
                    20,
                  )}
              <Field
                label={t(
                  "Бюджет, грн (необов’язково)",
                  "Бюджет, грн (необязательно)",
                )}
              >
                <input
                  type="number"
                  min="0"
                  max="10000000"
                  step="1"
                  value={b.budgetCents / 100 || ""}
                  onChange={(e) =>
                    brief({
                      budgetCents: Math.round(Number(e.target.value) * 100),
                    })
                  }
                />
              </Field>
            </div>
            {b.kind === "kitchen" && (
              <CheckField
                label={t("Потрібні верхні шафи", "Нужны верхние шкафы")}
                checked={b.upper}
                onChange={(upper) => brief({ upper })}
              />
            )}
            <Field label={t("Побажання до проєкту", "Пожелания к проекту")}>
              <textarea
                maxLength={4000}
                rows={3}
                value={b.notes}
                onChange={(e) => brief({ notes: e.target.value })}
                placeholder={t(
                  "Колір, стиль, особливості приміщення…",
                  "Цвет, стиль, особенности помещения…",
                )}
              />
            </Field>
          </>
        )}
        {step === 3 && (
          <>
            <h2>{t("Залишилося познайомитись", "Осталось познакомиться")}</h2>
            <div className="form-grid">
              <Field label={t("Ваше ім’я", "Ваше имя")}>
                <input
                  required
                  autoComplete="name"
                  maxLength={120}
                  value={input.name}
                  onChange={(e) => setInput({ ...input, name: e.target.value })}
                />
              </Field>
              <Field label={t("Телефон", "Телефон")}>
                <input
                  required
                  type="tel"
                  autoComplete="tel"
                  minLength={7}
                  maxLength={30}
                  placeholder="+380"
                  value={input.phone}
                  onChange={(e) =>
                    setInput({ ...input, phone: e.target.value })
                  }
                />
              </Field>
            </div>
            <Field
              label={t(
                "Електронна пошта (необов’язково)",
                "Электронная почта (необязательно)",
              )}
            >
              <input
                type="email"
                autoComplete="email"
                maxLength={200}
                value={input.email}
                onChange={(e) => setInput({ ...input, email: e.target.value })}
              />
            </Field>
            <label className="upload-zone">
              <ImagePlus size={24} />
              <strong>
                {t("Додайте фото або референси", "Добавьте фото или референсы")}
              </strong>
              <span>
                JPEG, PNG, WebP ·{" "}
                {t("до 5 фото, кожне до 10 МБ", "до 5 фото, каждое до 10 МБ")}
              </span>
              <input
                aria-label={t("Завантажити фото", "Загрузить фото")}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const fs = Array.from(e.target.files ?? []);
                  if (
                    photos.length + fs.length > 5 ||
                    fs.some((f) => f.size > 10 * 1024 * 1024)
                  ) {
                    setError(
                      t(
                        "До 5 фото, кожне до 10 МБ",
                        "До 5 фото, каждое до 10 МБ",
                      ),
                    );
                    return;
                  }
                  setPhotos([...photos, ...fs]);
                  setError("");
                  e.target.value = "";
                }}
              />
            </label>
            <div className="file-list">
              {photos.map((p, i) => (
                <span key={i}>
                  {p.name}
                  <button
                    type="button"
                    aria-label={t("Видалити", "Удалить")}
                    onClick={() => setPhotos(photos.filter((_, j) => j !== i))}
                  >
                    <X size={14} />
                  </button>
                </span>
              ))}
            </div>
            <small className="muted">
              {t(
                "Контакти використовуються для уточнення цієї заявки.",
                "Контакты используются для уточнения этой заявки.",
              )}
            </small>
          </>
        )}
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        <div className="form-actions">
          {step > 0 ? (
            <button
              type="button"
              className="button ghost"
              disabled={busy}
              onClick={() => {
                setError("");
                setStep(step - 1);
              }}
            >
              <ArrowLeft size={16} />
              {t("Назад", "Назад")}
            </button>
          ) : (
            <span />
          )}
          <button className="button primary" disabled={busy}>
            {busy
              ? t("Зберігаємо…", "Сохраняем…")
              : step === 3
                ? t("Отримати розрахунок", "Получить расчёт")
                : t("Продовжити", "Продолжить")}
            <ArrowRight size={17} />
          </button>
        </div>
      </form>
    </>
  );
  if (manual)
    return (
      <div className="manual-intake">
        <button className="text-link" onClick={() => navigate("/orders")}>
          <ArrowLeft size={16} />
          {t("До замовлень", "К заказам")}
        </button>
        {content}
      </div>
    );
  return (
    <div className="public-app">
      <header className="public-header">
        <div className="public-workshop"><Brand compact /><div><strong>{workshop?.workshop ?? "Mebli"}</strong><small>{workshop?.address || t("Меблі на замовлення", "Мебель на заказ")}</small></div></div>
        <div>
          <Language />
          <a href="#/orders" className="button small ghost">
            {t("Кабінет майстерні", "Кабинет мастерской")}
            <ArrowRight size={15} />
          </a>
        </div>
      </header>
      <main className="public-layout">
        <section className="public-story">
          <FurnitureScene wardrobe={b.kind === "wardrobe"} eager />
          <div className="public-story-content">
            <span className="eyebrow">
              <Leaf size={14} />
              {t("ПРОДУМАНО ДО ДЕТАЛЕЙ", "ПРОДУМАНО ДО ДЕТАЛЕЙ")}
            </span>
            <h2>
              {t("Ваші ідеї.\nНаші рішення.", "Ваши идеи.\nНаши решения.")}
            </h2>
            <p>
              {t(
                "Від першого ескізу до улюбленого куточка вдома.",
                "От первого эскиза до любимого уголка дома.",
              )}
            </p>
            <div className="story-features">
              <span>
                <CheckCircle2 size={17} />
                {t("Три комплектації", "Три комплектации")}
              </span>
              <span>
                <ShieldCheck size={17} />
                {t("Прозорий розрахунок", "Прозрачный расчёт")}
              </span>
            </div>
          </div>
          <span className="interior-index">
            {b.kind === "kitchen" ? "01 / KITCHEN" : "02 / WARDROBE"}
          </span>
        </section>
        <section className="public-form">{content}</section>
      </main>
      <footer className="public-footer">
        © {new Date().getFullYear()} {workshop?.workshop ?? "Mebli"} ·{" "}
        {t("Меблі починаються з ідеї", "Мебель начинается с идеи")}
        {workshop?.email.endsWith(".example") && <span className="public-demo-disclaimer">{t("Портфоліо · демонстраційна майстерня. Зображення згенеровані. Заявки не передаються реальному виробнику.", "Портфолио · демонстрационная мастерская. Изображения сгенерированы. Заявки не передаются реальному производителю.")}</span>}
      </footer>
    </div>
  );
}
