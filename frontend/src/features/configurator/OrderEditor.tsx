import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileText,
  History,
  ImagePlus,
  Layers3,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from "lucide-react";
import { useApp, errorText } from "../../app/context";
import {
  api,
  date,
  money,
  navigate,
  numberLabel,
  post,
} from "../../shared/api";
import type {
  Calculation,
  Module,
  Order,
  Package,
  Revision,
  Terms,
  VariantInput,
} from "../../shared/types";
import {
  CheckField,
  Empty,
  Field,
  Spinner,
  Status,
  statusOrder,
  useStatus,
} from "../../shared/ui";
import { ModuleDiagram } from "../../shared/Furniture";
import ProjectDossier, { ProposalScope } from "../orders/ProjectDossier";

export default function OrderEditor({
  id,
  initialTab = "details",
}: {
  id: string;
  initialTab?: string;
}) {
  const { orders, catalog, staff, lang, t, refresh, notify } = useApp();
  const [order, setOrder] = useState<Order | null>(
    orders.find((o) => o.id === id) ?? null,
  );
  const [tab, setTab] = useState(initialTab);
  const [inputs, setInputs] = useState<VariantInput[]>([]);
  const [calcs, setCalcs] = useState<Calculation[]>([]);
  const [tier, setTier] = useState(0);
  const [selection, setSelection] = useState("");
  const [dirty, setDirty] = useState(false);
  const [showContacts, setShowContacts] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [selectedRevision, setSelectedRevision] = useState("");
  const [terms, setTerms] = useState<Terms>({
    language: lang,
    leadTime: t("4–6 тижнів", "4–6 недель"),
    payment: t("50% передплата", "50% предоплата"),
    validDays: 14,
    note: "",
  });
  const labelStatus = useStatus();
  useEffect(() => {
    let ignore = false;
    api<Order>("/orders/" + id)
      .then((o) => {
        if (ignore) return;
        setOrder(o);
        setInputs(
          o.variants?.length
            ? structuredClone(o.variants.map((c) => c.input))
            : (catalog?.packages ?? []).map((p) => ({
                id: p.id,
                package: p,
                modules: [],
                deliveryCents: 0,
                discountCents: 0,
                adjustments: [],
              })),
        );
        setCalcs(o.variants ?? []);
        return api<Revision[]>("/orders/" + id + "/revisions");
      })
      .then((rs) => {
        if (!ignore && rs) {
          setRevisions(rs);
          if (rs[0]) {
            setTerms(rs[0].terms);
            setSelectedRevision(rs[0].id);
          }
        }
      })
      .catch((e) => {
        if (!ignore) setError(errorText(e, lang));
      });
    return () => {
      ignore = true;
    };
  }, [id]);
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);
  if (!catalog) return <Spinner />;
  if (!order) return error ? <div className="error">{error}</div> : <Spinner />;
  const o = order,
    s = catalog,
    v = inputs[tier],
    c = calcs[tier],
    selected = v?.modules.find((m) => m.id === selection),
    latest = revisions.find((r) => r.id === selectedRevision) ?? revisions[0];
  const name = (item: { name: string; nameRU: string }) =>
    lang === "uk" ? item.name : item.nameRU;
  function patchInput(p: Partial<VariantInput>) {
    setInputs((prev) => prev.map((a, i) => (i === tier ? { ...a, ...p } : a)));
    setDirty(true);
  }
  function patchModule(p: Partial<Module>) {
    if (!v || !selected) return;
    patchInput({
      modules: v.modules.map((m) =>
        m.id === selected.id ? { ...m, ...p } : m,
      ),
    });
  }
  async function saveDetails(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const next = await api<Order>("/orders/" + o.id, {
        method: "PATCH",
        body: JSON.stringify({
          version: o.version,
          status: o.status,
          assignee: o.assignee,
          name: o.name,
          phone: o.phone,
          email: o.email,
          brief: o.brief,
        }),
      });
      setOrder(next);
      await refresh();
      notify(t("Дані збережено", "Данные сохранены"));
    } catch (e) {
      setError(errorText(e, lang));
    } finally {
      setBusy(false);
    }
  }
  async function recalc() {
    setBusy(true);
    setError("");
    try {
      const next = await Promise.all(
        inputs.map((v) => post<Calculation>("/calculate", v)),
      );
      setCalcs(next);
      setDirty(false);
      notify(
        t("Усі комплектації перераховано", "Все комплектации пересчитаны"),
      );
    } catch (e) {
      setError(errorText(e, lang));
    } finally {
      setBusy(false);
    }
  }
  async function saveRevision() {
    setBusy(true);
    setError("");
    try {
      const next = await post<{ order: Order; revision: Revision }>(
        "/orders/" + o.id + "/revisions",
        { version: o.version, variants: inputs, terms },
      );
      setOrder(next.order);
      setCalcs(next.order.variants);
      setRevisions([next.revision, ...revisions]);
      setSelectedRevision(next.revision.id);
      setDirty(false);
      await refresh();
      notify(t("Версію розрахунку збережено", "Версия расчёта сохранена"));
    } catch (e) {
      setError(errorText(e, lang));
    } finally {
      setBusy(false);
    }
  }
  async function download() {
    if (!latest) return;
    setBusy(true);
    try {
      const response = await fetch("/api/v1/revisions/" + latest.id + "/pdf");
      if (!response.ok)
        throw new Error(
          t(
            "PDF тимчасово недоступний. Перевірте сервіс PDF і повторіть спробу.",
            "PDF временно недоступен. Проверьте сервис PDF и повторите попытку.",
          ),
        );
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `mebli-${o.number}-v${latest.number}-${latest.terms.language}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  function addModule(templateId: string) {
    const template = s.templates.find((m) => m.id === templateId);
    if (!template || !v) return;
    const m: Module = {
      id: crypto.randomUUID(),
      template: templateId,
      width: template.width,
      height: template.height,
      depth: template.depth,
      shelves: template.shelves,
      doors: template.doors,
      drawers: template.drawers,
      sliding: false,
      counter: ["base", "sink", "drawers", "corner"].includes(templateId),
    };
    patchInput({ modules: [...v.modules, m] });
    setSelection(m.id);
  }
  async function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      Array.from(files).forEach((f) => form.append("photos", f));
      const out = await api<Order>("/orders/" + o.id + "/photos", {
        method: "POST",
        body: form,
      });
      setOrder(out);
      await refresh();
    } catch (e) {
      setError(errorText(e, lang));
    } finally {
      setBusy(false);
    }
  }
  const packageSelect = (
    key: keyof Pick<
      Package,
      "board" | "facade" | "hinge" | "slide" | "counter"
    >,
    label: string,
    filter: (category: string) => boolean,
  ) => (
    <Field label={label}>
      <select
        value={v?.package[key]}
        onChange={(e) =>
          patchInput({ package: { ...v.package, [key]: e.target.value } })
        }
      >
        {s.prices
          .filter((p) => filter(p.category))
          .map((p) => (
            <option key={p.id} value={p.id}>
              {name(p)}
            </option>
          ))}
      </select>
    </Field>
  );
  return (
    <>
      <button className="back-link" onClick={() => navigate("/orders")}>
        <ArrowLeft size={15} />
        {t("Усі замовлення", "Все заказы")}
      </button>
      <div className="page-heading detail-heading">
        <div>
          <div className="section-kicker">
            {numberLabel(o.number)} · {date(o.createdAt, lang)}
          </div>
          <h1>
            {o.brief.kind === "kitchen"
              ? t("Кухня", "Кухня")
              : t("Шафа", "Шкаф")}{" "}
            <span className="muted">/</span> {o.name}
          </h1>
          <p>
            {o.brief.width} × {o.brief.height} × {o.brief.depth} мм{" "}
            <span className="inline-dot">·</span>
            {staff.find((u) => u.id === o.assignee)?.name ??
              t("Без відповідального", "Без ответственного")}
          </p>
        </div>
        <Status value={o.status} />
      </div>
      <div className="editor-tabs">
        {[
          { id: "details", uk: "Заявка", ru: "Заявка", icon: FileText },
          {
            id: "configurator",
            uk: "Конфігуратор",
            ru: "Конфигуратор",
            icon: Layers3,
          },
          {
            id: "proposal",
            uk: "Комерційна пропозиція",
            ru: "Коммерческое предложение",
            icon: FileText,
          },
          { id: "history", uk: "Історія", ru: "История", icon: History },
        ].map((a) => (
          <button
            key={a.id}
            className={tab === a.id ? "active" : ""}
            onClick={() => setTab(a.id)}
          >
            <a.icon size={16} />
            {t(a.uk, a.ru)}
            {a.id === "proposal" && o.revision > 0 && (
              <span className="tag">v{o.revision}</span>
            )}
          </button>
        ))}
      </div>
      {tab === "details" && <ProjectDossier order={o} onOpen={setTab} />}
      {tab === "proposal" && <ProposalScope />}
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      {tab === "details" && (
        <div className="detail-grid">
          <form id="order-details" className="panel padded" onSubmit={saveDetails}>
            <h2>{t("Клієнт та проєкт", "Клиент и проект")}</h2>
            <label className="contact-visibility"><input type="checkbox" checked={showContacts} onChange={e => setShowContacts(e.target.checked)} />{t("Показати контакти для редагування", "Показать контакты для редактирования")}</label>
            <div className="form-grid">
              <Field label={t("Ім’я клієнта", "Имя клиента")}>
                <input
                  required
                  maxLength={120}
                  value={o.name}
                  onChange={(e) => setOrder({ ...o, name: e.target.value })}
                />
              </Field>
              <Field label={t("Телефон", "Телефон")}>
                <input
                  required
                  type="text"
                  minLength={7}
                  maxLength={30}
                  value={showContacts ? o.phone : "+380 •• ••• •• ••"}
                  readOnly={!showContacts}
                  onChange={(e) => setOrder({ ...o, phone: e.target.value })}
                />
              </Field>
              <Field label={t("Пошта", "Почта")}>
                <input
                  type={showContacts ? "email" : "text"}
                  value={showContacts ? o.email : (o.email ? "••••@••••" : "")}
                  readOnly={!showContacts}
                  onChange={(e) => setOrder({ ...o, email: e.target.value })}
                />
              </Field>
              <Field label={t("Відповідальний", "Ответственный")}>
                <select
                  value={o.assignee}
                  onChange={(e) => setOrder({ ...o, assignee: e.target.value })}
                >
                  <option value="">{t("Не призначено", "Не назначен")}</option>
                  {staff
                    .filter((u) => u.active)
                    .map((u) => (
                      <option value={u.id} key={u.id}>
                        {u.name}
                      </option>
                    ))}
                </select>
              </Field>
              <Field label={t("Статус", "Статус")}>
                <select
                  value={o.status}
                  onChange={(e) => setOrder({ ...o, status: e.target.value })}
                >
                  {statusOrder.map((st) => (
                    <option key={st} value={st}>
                      {labelStatus(st)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t("Бюджет клієнта, грн", "Бюджет клиента, грн")}>
                <input
                  min="0"
                  max="100000000"
                  type="number"
                  value={o.brief.budgetCents / 100 || ""}
                  onChange={(e) =>
                    setOrder({
                      ...o,
                      brief: {
                        ...o.brief,
                        budgetCents: Math.round(Number(e.target.value) * 100),
                      },
                    })
                  }
                />
              </Field>
            </div>
            <Field label={t("Побажання та примітки", "Пожелания и примечания")}>
              <textarea
                rows={4}
                maxLength={4000}
                value={o.brief.notes}
                onChange={(e) =>
                  setOrder({
                    ...o,
                    brief: { ...o.brief, notes: e.target.value },
                  })
                }
              />
            </Field>
            <button disabled={busy} className="button primary">
              <Save size={16} />
              {t("Зберегти дані", "Сохранить данные")}
            </button>
          </form>
          <div className="detail-aside">
            <div className="panel padded">
              <h3>{t("Початкова оцінка", "Первоначальная оценка")}</h3>
              {o.estimate.supported ? (
                <>
                  <div className="estimate-value">
                    {money(o.estimate.minCents, lang)}
                    <br />— {money(o.estimate.maxCents, lang)}
                  </div>
                  <span className="approx-label">
                    {t(
                      "приблизно · за даними заявки",
                      "примерно · по данным заявки",
                    )}
                  </span>
                </>
              ) : (
                <p className="muted">
                  {t(
                    "Потрібен індивідуальний розрахунок",
                    "Нужен индивидуальный расчёт",
                  )}
                </p>
              )}
              <button
                className="button ghost full"
                onClick={() => setTab("configurator")}
              >
                {t("До конфігуратора", "К конфигуратору")}
                <ArrowRight size={16} />
              </button>
            </div>
            <div className="panel padded">
              <h3>{t("Фото та референси", "Фото и референсы")}</h3>
              <div className="photo-grid">
                {o.photos.map((p) => (
                  <a
                    key={p.id}
                    href={"/api/v1/photos/" + p.id}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <img src={"/api/v1/photos/" + p.id} alt={p.name} />
                  </a>
                ))}
              </div>
              {o.photos.length < 5 && (
                <label className="photo-upload">
                  <ImagePlus size={18} />
                  {t("Додати фото", "Добавить фото")}
                  <input
                    disabled={busy}
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => addPhotos(e.target.files)}
                  />
                </label>
              )}
            </div>
          </div>
        </div>
      )}
      {tab === "configurator" && (
        <>
          <div className="config-toolbar">
            <div className="tier-tabs">
              {inputs.map((a, i) => (
                <button
                  key={a.id}
                  className={tier === i ? "active" : ""}
                  onClick={() => {
                    setTier(i);
                    setSelection("");
                  }}
                >
                  {name(a.package)}
                </button>
              ))}
            </div>
            <div className="button-row">
              {dirty && (
                <span className="dirty-label">
                  {t("Потрібен перерахунок", "Нужен пересчёт")}
                </span>
              )}
              <button
                disabled={busy || !inputs.length}
                className="button ghost"
                onClick={recalc}
              >
                <RefreshCw size={15} />
                {t("Перерахувати", "Пересчитать")}
              </button>
              <button
                disabled={busy || !inputs.length}
                className="button primary"
                onClick={saveRevision}
              >
                <Save size={15} />
                {t("Зберегти версію", "Сохранить версию")}
              </button>
            </div>
          </div>
          {v && (
            <div className="config-grid">
              <section className="config-main">
                <div className="panel">
                  <div className="panel-title">
                    <div>
                      <h2>
                        {t("Склад вашого проєкту", "Состав вашего проекта")}
                      </h2>
                      <span className="muted">
                        {v.modules.length}{" "}
                        {t("модулів · схема складу", "модулей · схема состава")}
                      </span>
                    </div>
                    <select
                      aria-label={t("Додати модуль", "Добавить модуль")}
                      value=""
                      onChange={(e) => addModule(e.target.value)}
                    >
                      <option value="">
                        + {t("Додати модуль", "Добавить модуль")}
                      </option>
                      {s.templates.map((m) => (
                        <option key={m.id} value={m.id}>
                          {name(m)}
                        </option>
                      ))}
                    </select>
                  </div>
                  {v.modules.length ? (
                    <>
                      <ModuleDiagram
                        modules={v.modules}
                        templates={s.templates}
                        selected={selection}
                        onSelect={setSelection}
                      />
                      <div className="module-chips">
                        {v.modules.map((m, i) => (
                          <button
                            key={m.id}
                            className={selection === m.id ? "active" : ""}
                            onClick={() => setSelection(m.id)}
                          >
                            <span>{i + 1}</span>
                            {name(
                              s.templates.find((t) => t.id === m.template) ?? {
                                name: m.template,
                                nameRU: m.template,
                              },
                            )}
                            <small>{m.width} мм</small>
                          </button>
                        ))}
                      </div>
                    </>
                  ) : (
                    <Empty
                      title={t(
                        "Додайте перший модуль",
                        "Добавьте первый модуль",
                      )}
                      text={t(
                        "Оберіть тумбу або секцію зі списку вище.",
                        "Выберите тумбу или секцию из списка выше.",
                      )}
                    />
                  )}
                </div>
                <div className="panel padded">
                  <div className="panel-title flush">
                    <h2>
                      {t("Матеріали та фурнітура", "Материалы и фурнитура")}
                    </h2>
                    <span className="approx-label">
                      {t("Ціни приблизні", "Цены примерные")}
                    </span>
                  </div>
                  <div className="form-grid">
                    {packageSelect(
                      "board",
                      t("Корпус", "Корпус"),
                      (u) => u === "board",
                    )}
                    {packageSelect(
                      "facade",
                      t("Фасади", "Фасады"),
                      (u) => u === "board",
                    )}
                    {packageSelect(
                      "hinge",
                      t("Петлі", "Петли"),
                      (u) => u === "hinge",
                    )}
                    {packageSelect(
                      "slide",
                      t("Напрямні шухляд", "Направляющие ящиков"),
                      (u) => u === "slide",
                    )}
                    {packageSelect(
                      "counter",
                      t("Стільниця", "Столешница"),
                      (u) => u === "counter",
                    )}
                  </div>
                  <button
                    className="text-link"
                    onClick={() => {
                      setInputs(
                        inputs.map((a, i) =>
                          i === tier
                            ? a
                            : { ...a, modules: structuredClone(v.modules) },
                        ),
                      );
                      setDirty(true);
                      notify(
                        t(
                          "Склад скопійовано в інші комплектації",
                          "Состав скопирован в другие комплектации",
                        ),
                      );
                    }}
                  >
                    <Copy size={14} />
                    {t(
                      "Застосувати склад до всіх варіантів",
                      "Применить состав ко всем вариантам",
                    )}
                  </button>
                </div>
                <div className="panel padded">
                  <h2>{t("Доставка та поправки", "Доставка и поправки")}</h2>
                  <div className="form-grid">
                    <Field label={t("Доставка, грн", "Доставка, грн")}>
                      <input
                        type="number"
                        min="0"
                        max="1000000"
                        step="0.01"
                        value={v.deliveryCents / 100}
                        onChange={(e) =>
                          patchInput({
                            deliveryCents: Math.round(
                              Number(e.target.value) * 100,
                            ),
                          })
                        }
                      />
                    </Field>
                    <Field label={t("Знижка, грн", "Скидка, грн")}>
                      <input
                        type="number"
                        min="0"
                        max="1000000"
                        step="0.01"
                        value={v.discountCents / 100}
                        onChange={(e) =>
                          patchInput({
                            discountCents: Math.round(
                              Number(e.target.value) * 100,
                            ),
                          })
                        }
                      />
                    </Field>
                  </div>
                  {v.adjustments?.map((a, i) => (
                    <div className="adjustment-row" key={i}>
                      <Field label={t("Назва", "Название")}>
                        <input
                          value={a.label}
                          onChange={(e) =>
                            patchInput({
                              adjustments: v.adjustments.map((x, j) =>
                                j === i ? { ...x, label: e.target.value } : x,
                              ),
                            })
                          }
                        />
                      </Field>
                      <Field label={t("Сума, грн", "Сумма, грн")}>
                        <input
                          type="number"
                          step="0.01"
                          value={a.cents / 100}
                          onChange={(e) =>
                            patchInput({
                              adjustments: v.adjustments.map((x, j) =>
                                j === i
                                  ? {
                                      ...x,
                                      cents: Math.round(
                                        Number(e.target.value) * 100,
                                      ),
                                    }
                                  : x,
                              ),
                            })
                          }
                        />
                      </Field>
                      <Field label={t("Пояснення", "Пояснение")}>
                        <input
                          required
                          value={a.reason}
                          onChange={(e) =>
                            patchInput({
                              adjustments: v.adjustments.map((x, j) =>
                                j === i ? { ...x, reason: e.target.value } : x,
                              ),
                            })
                          }
                        />
                      </Field>
                      <button
                        className="icon-button"
                        aria-label={t("Видалити поправку", "Удалить поправку")}
                        onClick={() =>
                          patchInput({
                            adjustments: v.adjustments.filter(
                              (_, j) => j !== i,
                            ),
                          })
                        }
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                  <button
                    className="text-link"
                    onClick={() =>
                      patchInput({
                        adjustments: [
                          ...(v.adjustments ?? []),
                          { label: "", cents: 0, reason: "" },
                        ],
                      })
                    }
                  >
                    <Plus size={15} />
                    {t(
                      "Додати поправку з поясненням",
                      "Добавить поправку с пояснением",
                    )}
                  </button>
                </div>
                {c && (
                  <div className="panel">
                    <div className="panel-title">
                      <h2>
                        {t("Розшифровка розрахунку", "Расшифровка расчёта")}
                      </h2>
                      {dirty && (
                        <span className="dirty-label">
                          {t("Попередній розрахунок", "Предыдущий расчёт")}
                        </span>
                      )}
                    </div>
                    <div className="table-scroll">
                      <table className="estimate-table">
                        <thead>
                          <tr>
                            <th>{t("Позиція", "Позиция")}</th>
                            <th>{t("Кількість", "Количество")}</th>
                            <th>{t("Ціна / од.", "Цена / ед.")}</th>
                            <th>{t("Сума", "Сумма")}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {c.lines.map((l, i) => (
                            <tr key={i}>
                              <td>{lang === "uk" ? l.label : l.labelRU}</td>
                              <td>
                                {Number(l.quantity).toLocaleString(
                                  lang === "uk" ? "uk-UA" : "ru-UA",
                                  { maximumFractionDigits: 4 },
                                )}{" "}
                                {l.unit === "m2"
                                  ? "м²"
                                  : l.unit === "m"
                                    ? "м"
                                    : l.unit === "set"
                                      ? t("компл.", "компл.")
                                      : t("шт.", "шт.")}
                              </td>
                              <td>{money(l.unitCents, lang, 2)}</td>
                              <td>{money(l.totalCents, lang, 2)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </section>
              <aside className="config-aside">
                {selected ? (
                  <div className="panel padded module-inspector">
                    <div className="panel-title flush">
                      <h3>{t("Параметри модуля", "Параметры модуля")}</h3>
                      <button
                        className="icon-button danger"
                        aria-label={t("Видалити модуль", "Удалить модуль")}
                        onClick={() => {
                          patchInput({
                            modules: v.modules.filter(
                              (m) => m.id !== selected.id,
                            ),
                          });
                          setSelection("");
                        }}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                    {(
                      [
                        "width",
                        "height",
                        "depth",
                        "shelves",
                        "doors",
                        "drawers",
                      ] as const
                    ).map((key, i) => (
                      <Field
                        key={key}
                        label={
                          [
                            t("Ширина, мм", "Ширина, мм"),
                            t("Висота, мм", "Высота, мм"),
                            t("Глибина, мм", "Глубина, мм"),
                            t("Полиці", "Полки"),
                            t("Двері", "Двери"),
                            t("Шухляди", "Ящики"),
                          ][i]
                        }
                      >
                        <input
                          type="number"
                          min={i < 3 ? 100 : 0}
                          max={[3000, 3200, 1200, 20, 6, 10][i]}
                          step="1"
                          value={selected[key]}
                          onChange={(e) =>
                            patchModule({ [key]: Number(e.target.value) })
                          }
                        />
                      </Field>
                    ))}
                    <CheckField
                      label={t("Зі стільницею", "Со столешницей")}
                      checked={selected.counter}
                      onChange={(counter) => patchModule({ counter })}
                    />
                    <CheckField
                      label={t("Розсувні двері", "Раздвижные двери")}
                      checked={selected.sliding}
                      onChange={(sliding) => patchModule({ sliding })}
                    />
                  </div>
                ) : (
                  <div className="panel padded">
                    <Layers3 size={24} className="muted" />
                    <h3>
                      {t(
                        "Кожна деталь під контролем",
                        "Каждая деталь под контролем",
                      )}
                    </h3>
                    <p className="muted">
                      {t(
                        "Оберіть модуль на схемі, щоб змінити його розміри та наповнення.",
                        "Выберите модуль на схеме, чтобы изменить его размеры и наполнение.",
                      )}
                    </p>
                  </div>
                )}
                <div className="total-card">
                  <span>
                    {t("ВАРТІСТЬ КОМПЛЕКТАЦІЇ", "СТОИМОСТЬ КОМПЛЕКТАЦИИ")}
                  </span>
                  <strong>
                    {dirty ? "—" : c ? money(c.totalCents, lang) : "—"}
                  </strong>
                  <small>
                    {dirty
                      ? t(
                          "Перерахуйте після змін",
                          "Пересчитайте после изменений",
                        )
                      : t(
                          "приблизно, з урахуванням робіт",
                          "примерно, с учётом работ",
                        )}
                  </small>
                  {c && (
                    <dl>
                      <div>
                        <dt>{t("Собівартість", "Себестоимость")}</dt>
                        <dd>{money(c.costCents, lang)}</dd>
                      </div>
                      <div>
                        <dt>
                          {t("Націнка", "Наценка")} {c.markupBP / 100}%
                        </dt>
                        <dd>{money(c.markupCents, lang)}</dd>
                      </div>
                      <div>
                        <dt>{t("Запас плит", "Запас плит")}</dt>
                        <dd>{c.wasteBP / 100}%</dd>
                      </div>
                    </dl>
                  )}
                  <button
                    className="button light full"
                    onClick={() => setTab("proposal")}
                  >
                    {t("До пропозиції", "К предложению")}
                    <ArrowRight size={15} />
                  </button>
                </div>
              </aside>
            </div>
          )}
        </>
      )}
      {tab === "proposal" && (
        <>
          <div className="section-header">
            <div>
              <h2>
                {t(
                  "Три способи втілити вашу ідею",
                  "Три способа воплотить вашу идею",
                )}
              </h2>
              <p className="muted">
                {t(
                  "Порівняйте комплектації та збережіть пропозицію для клієнта.",
                  "Сравните комплектации и сохраните предложение для клиента.",
                )}
              </p>
            </div>
            <button
              disabled={busy || !inputs.length}
              className="button primary"
              onClick={saveRevision}
            >
              <Save size={16} />
              {t("Зберегти нову версію КП", "Сохранить новую версию КП")}
            </button>
          </div>
          <div className="comparison-grid">
            {inputs.map((iv, i) => {
              const calc = calcs[i];
              const priceName = (id: string) => {
                const p = s.prices.find((p) => p.id === id);
                return p ? name(p) : id;
              };
              return (
                <article
                  key={iv.id}
                  className={
                    "comparison-card " + (i === 1 ? "recommended" : "")
                  }
                >
                  <div className="comparison-top">
                    <span>0{i + 1}</span>
                    {i === 1 && (
                      <span className="tag">
                        {t("БАЛАНС ЦІНИ ТА ЯКОСТІ", "БАЛАНС ЦЕНЫ И КАЧЕСТВА")}
                      </span>
                    )}
                  </div>
                  <h2>{name(iv.package)}</h2>
                  <p>
                    {
                      [
                        t(
                          "Практичний вибір на щодень",
                          "Практичный выбор на каждый день",
                        ),
                        t(
                          "Більше можливостей для комфорту",
                          "Больше возможностей для комфорта",
                        ),
                        t("Увага до кожної деталі", "Внимание к каждой детали"),
                      ][i]
                    }
                  </p>
                  <div className="comparison-price">
                    {dirty ? "—" : calc ? money(calc.totalCents, lang) : "—"}
                  </div>
                  <small>
                    {t("приблизна вартість", "примерная стоимость")}
                  </small>
                  <hr />
                  {[
                    [t("Корпус", "Корпус"), iv.package.board],
                    [t("Фасади", "Фасады"), iv.package.facade],
                    ...(iv.modules.some(m => m.doors > 0 && !m.sliding) ? [[t("Петлі", "Петли"), iv.package.hinge]] : []),
                    ...(iv.modules.some(m => m.drawers > 0) ? [[t("Напрямні", "Направляющие"), iv.package.slide]] : []),
                    ...(iv.modules.some(m => m.sliding) ? [[t("Розсувна система", "Раздвижная система"), calc?.lines.find(l => s.prices.find(p => p.id === l.priceId)?.category === "sliding")?.priceId ?? (iv.modules.reduce((sum,m) => sum + (m.sliding ? m.width : 0),0) <= 2300 ? "sliding-kit-2" : "sliding-kit-3")]] : []),
                    ...(iv.modules.some(m => m.counter) ? [[t("Стільниця", "Столешница"), iv.package.counter]] : []),
                  ].map(([l, val]) => (
                    <div key={l} className="comparison-property">
                      <Check size={15} />
                      <div>
                        <small>{l}</small>
                        <span>{priceName(val)}</span>
                      </div>
                    </div>
                  ))}
                  <button
                    className="button ghost full"
                    onClick={() => {
                      setTier(i);
                      setTab("configurator");
                    }}
                  >
                    {t("Змінити комплектацію", "Изменить комплектацию")}
                    <ChevronRight size={15} />
                  </button>
                </article>
              );
            })}
          </div>
          <div className="proposal-grid">
            <div className="panel padded">
              <h2>{t("Умови пропозиції", "Условия предложения")}</h2>
              <p className="muted">
                {t(
                  "Зміни потраплять у PDF після збереження нової версії.",
                  "Изменения попадут в PDF после сохранения новой версии.",
                )}
              </p>
              <div className="form-grid">
                <Field label={t("Мова PDF", "Язык PDF")}>
                  <select
                    value={terms.language}
                    onChange={(e) =>
                      setTerms({
                        ...terms,
                        language: e.target.value as "uk" | "ru",
                      })
                    }
                  >
                    <option value="uk">Українська</option>
                    <option value="ru">Русский</option>
                  </select>
                </Field>
                <Field label={t("Дійсність, днів", "Срок действия, дней")}>
                  <input
                    type="number"
                    min="1"
                    max="365"
                    value={terms.validDays}
                    onChange={(e) =>
                      setTerms({ ...terms, validDays: Number(e.target.value) })
                    }
                  />
                </Field>
                <Field label={t("Термін виготовлення", "Срок изготовления")}>
                  <input
                    maxLength={200}
                    value={terms.leadTime}
                    onChange={(e) =>
                      setTerms({ ...terms, leadTime: e.target.value })
                    }
                  />
                </Field>
                <Field label={t("Умови оплати", "Условия оплаты")}>
                  <input
                    maxLength={1000}
                    value={terms.payment}
                    onChange={(e) =>
                      setTerms({ ...terms, payment: e.target.value })
                    }
                  />
                </Field>
              </div>
              <Field
                label={t(
                  "Додаткова інформація для клієнта",
                  "Дополнительная информация для клиента",
                )}
              >
                <textarea
                  rows={3}
                  maxLength={4000}
                  value={terms.note}
                  onChange={(e) => setTerms({ ...terms, note: e.target.value })}
                />
              </Field>
            </div>
            <div className="panel padded">
              <div className="document-icon">
                <FileText size={32} />
              </div>
              <h2>
                {t(
                  "Пропозиція, яку приємно відкрити",
                  "Предложение, которое приятно открыть",
                )}
              </h2>
              <p className="muted">
                {t(
                  "Комплектації, вартість та умови в одному документі. Внутрішня собівартість залишається в кабінеті.",
                  "Комплектации, стоимость и условия в одном документе. Внутренняя себестоимость остаётся в кабинете.",
                )}
              </p>
              {revisions.length > 0 ? (
                <>
                  <Field label={t("Збережена версія", "Сохранённая версия")}>
                    <select
                      value={latest?.id}
                      onChange={(e) => setSelectedRevision(e.target.value)}
                    >
                      {revisions.map((r) => (
                        <option key={r.id} value={r.id}>
                          v{r.number} · {date(r.createdAt, lang)} ·{" "}
                          {r.terms.language.toUpperCase()}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <button
                    className="button primary full"
                    disabled={busy}
                    onClick={download}
                  >
                    <Download size={17} />
                    {busy
                      ? t("Готуємо…", "Готовим…")
                      : t("Завантажити PDF", "Скачать PDF")}
                  </button>
                  <a
                    className="button ghost full"
                    href={"/api/v1/revisions/" + latest?.id + "/preview"}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <ExternalLink size={16} />
                    {t("Відкрити передперегляд", "Открыть предпросмотр")}
                  </a>
                </>
              ) : (
                <div className="notice">
                  {t(
                    "Збережіть першу версію, щоб створити PDF.",
                    "Сохраните первую версию, чтобы создать PDF.",
                  )}
                </div>
              )}
            </div>
          </div>
          {latest && (
            <div className="panel preview-panel">
              <div className="panel-title">
                <h3>
                  {t("Передперегляд", "Предпросмотр")} · v{latest.number}
                </h3>
                <span className="muted">
                  {t(
                    "Зафіксовані ціни та склад",
                    "Зафиксированные цены и состав",
                  )}
                </span>
              </div>
              <iframe
                title={t("Комерційна пропозиція", "Коммерческое предложение")}
                src={"/api/v1/revisions/" + latest.id + "/preview"}
              />
            </div>
          )}
        </>
      )}
      {tab === "history" && (
        <div className="panel padded history-panel">
          <h2>{t("Історія проєкту", "История проекта")}</h2>
          {[...o.events].reverse().map((e, i) => (
            <div className="history-event" key={i}>
              <span className="history-dot" />
              <div>
                <strong>{lang === "uk" ? e.text : e.textRU}</strong>
                <p>
                  {e.actor} ·{" "}
                  {new Intl.DateTimeFormat(lang === "uk" ? "uk-UA" : "ru-UA", {
                    dateStyle: "medium",
                    timeStyle: "short",
                    timeZone: "Europe/Kyiv",
                  }).format(new Date(e.at))}
                </p>
              </div>
            </div>
          ))}
          <h3>{t("Збережені розрахунки", "Сохранённые расчёты")}</h3>
          {revisions.length ? (
            revisions.map((r) => (
              <button
                className="revision-item"
                key={r.id}
                onClick={() => {
                  setSelectedRevision(r.id);
                  setTab("proposal");
                }}
              >
                <FileText size={18} />
                <span>
                  v{r.number} · {r.actor}
                </span>
                <small>{date(r.createdAt, lang)}</small>
                <ChevronRight size={16} />
              </button>
            ))
          ) : (
            <p className="muted">
              {t("Ще немає збережених версій.", "Ещё нет сохранённых версий.")}
            </p>
          )}
        </div>
      )}
    </>
  );
}
