import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Check,
  Plus,
  Save,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { errorText, useApp } from "../../app/context";
import { api, post } from "../../shared/api";
import type { Price, Settings as SettingsType, User } from "../../shared/types";
import { CheckField, Field, Modal, Spinner } from "../../shared/ui";

export default function Settings() {
  const { user, lang, t, refresh, notify, staff } = useApp();
  const [s, setS] = useState<SettingsType | null>(null);
  const [tab, setTab] = useState("general");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [notification, setNotification] = useState({ pending: 0, failed: 0 });
  const [price, setPrice] = useState<Price | null>(null);
  const [search, setSearch] = useState("");
  const [staffModal, setStaffModal] = useState(false);
  const [staffInput, setStaffInput] = useState({
    name: "",
    email: "",
    password: "",
  });
  const [editUser, setEditUser] = useState<User | null>(null);
  const [password, setPassword] = useState("");
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (user?.role !== "owner") return;
    api<{ settings: SettingsType; telegramConfigured: boolean }>("/settings")
      .then((out) => {
        setS(out.settings);
        setConfigured(out.telegramConfigured);
      })
      .catch((e) => setError(errorText(e, lang)));
    api<{ pending: number; failed: number }>("/notifications")
      .then(setNotification)
      .catch(() => {});
  }, []);
  if (user?.role !== "owner")
    return (
      <div className="panel padded">
        <ShieldCheck size={28} />
        <h2>{t("Налаштування власника", "Настройки владельца")}</h2>
        <p>
          {t(
            "Прайси, співробітників та повідомлення налаштовує власник майстерні.",
            "Прайсы, сотрудников и уведомления настраивает владелец мастерской.",
          )}
        </p>
      </div>
    );
  if (!s) return error ? <div className="error">{error}</div> : <Spinner />;
  function patch(p: Partial<SettingsType>) {
    setS((prev) => (prev ? { ...prev, ...p } : prev));
    setDirty(true);
  }
  async function save() {
    setBusy(true);
    setError("");
    try {
      const next = await api<SettingsType>("/settings", {
        method: "PUT",
        body: JSON.stringify(s),
      });
      setS(next);
      setDirty(false);
      await refresh();
      notify(t("Налаштування збережено", "Настройки сохранены"));
    } catch (e) {
      setError(errorText(e, lang));
    } finally {
      setBusy(false);
    }
  }
  async function createStaff(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await post("/staff", staffInput);
      await refresh();
      setStaffModal(false);
      setStaffInput({ name: "", email: "", password: "" });
      notify(t("Менеджера додано", "Менеджер добавлен"));
    } catch (e) {
      setError(errorText(e, lang));
    } finally {
      setBusy(false);
    }
  }
  async function updateStaff(e: React.FormEvent) {
    e.preventDefault();
    if (!editUser) return;
    setBusy(true);
    try {
      await api("/staff/" + editUser.id, {
        method: "PATCH",
        body: JSON.stringify({ active: editUser.active, password }),
      });
      await refresh();
      setEditUser(null);
      setPassword("");
      notify(t("Доступ оновлено", "Доступ обновлён"));
    } catch (e) {
      setError(errorText(e, lang));
    } finally {
      setBusy(false);
    }
  }
  const name = (v: { name: string; nameRU: string }) =>
    lang === "uk" ? v.name : v.nameRU;
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="section-kicker">
            {t("ПРАВИЛА ВАШОЇ МАЙСТЕРНІ", "ПРАВИЛА ВАШЕЙ МАСТЕРСКОЙ")}
          </div>
          <h1>{t("Налаштування", "Настройки")}</h1>
          <p>
            {t(
              "Точніші дані. Впевненіші рішення.",
              "Точнее данные. Увереннее решения.",
            )}
          </p>
        </div>
        <div className="button-row">
          {dirty && (
            <span className="dirty-label">
              {t("Є незбережені зміни", "Есть несохранённые изменения")}
            </span>
          )}
          <button className="button primary" disabled={busy} onClick={save}>
            <Save size={16} />
            {t("Зберегти зміни", "Сохранить изменения")}
          </button>
        </div>
      </div>
      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}
      <div className="editor-tabs settings-tabs">
        {[
          ["general", "Майстерня", "Мастерская"],
          ["prices", "Прайси", "Прайсы"],
          ["templates", "Модулі", "Модули"],
          ["packages", "Комплектації", "Комплектации"],
          ["staff", "Команда", "Команда"],
          ["telegram", "Telegram", "Telegram"],
        ].map(([id, uk, ru]) => (
          <button
            className={tab === id ? "active" : ""}
            key={id}
            onClick={() => setTab(id)}
          >
            {t(uk, ru)}
          </button>
        ))}
      </div>
      {tab === "general" && (
        <div className="settings-grid">
          <section className="panel padded">
            <h2>{t("Візитівка майстерні", "Визитка мастерской")}</h2>
            <p className="muted">
              {t(
                "Ці дані потрапляють у нові комерційні пропозиції.",
                "Эти данные попадают в новые коммерческие предложения.",
              )}
            </p>
            {(
              ["workshop", "phone", "email", "address", "details"] as const
            ).map((key, i) => (
              <Field
                key={key}
                label={
                  [
                    t("Назва майстерні", "Название мастерской"),
                    t("Телефон", "Телефон"),
                    t("Електронна пошта", "Электронная почта"),
                    t("Адреса", "Адрес"),
                    t("Реквізити та інформація", "Реквизиты и информация"),
                  ][i]
                }
              >
                {key === "details" ? (
                  <textarea
                    rows={4}
                    maxLength={2000}
                    value={s[key]}
                    onChange={(e) => patch({ [key]: e.target.value })}
                  />
                ) : (
                  <input
                    maxLength={
                      key === "address" ? 500 : key === "workshop" ? 150 : 100
                    }
                    value={s[key]}
                    onChange={(e) => patch({ [key]: e.target.value })}
                  />
                )}
              </Field>
            ))}
          </section>
          <section className="panel padded">
            <div className="stat-icon green">
              <Settings2 size={20} />
            </div>
            <h2>{t("Правила розрахунку", "Правила расчёта")}</h2>
            {(["wasteBP", "markupBP", "rangeBP"] as const).map((key, i) => (
              <Field
                key={key}
                label={
                  [
                    t(
                      "Запас плитних матеріалів, %",
                      "Запас плитных материалов, %",
                    ),
                    t(
                      "Націнка на собівартість, %",
                      "Наценка на себестоимость, %",
                    ),
                    t(
                      "Діапазон клієнтської оцінки ±, %",
                      "Диапазон клиентской оценки ±, %",
                    ),
                  ][i]
                }
              >
                <input
                  type="number"
                  min="0"
                  max={[100, 500, 90][i]}
                  step="0.01"
                  value={s[key] / 100}
                  onChange={(e) =>
                    patch({ [key]: Math.round(Number(e.target.value) * 100) })
                  }
                />
              </Field>
            ))}
            <div className="notice">
              <ShieldCheck size={20} />
              <span>
                {t(
                  "Збережені версії КП зберігають попередні ціни. Нові правила застосовуються під час перерахунку.",
                  "Сохранённые версии КП сохраняют прежние цены. Новые правила применяются при пересчёте.",
                )}
              </span>
            </div>
          </section>
        </div>
      )}
      {tab === "prices" && (
        <section className="panel">
          <div className="panel-title">
            <div>
              <h2>{t("Каталог цін", "Каталог цен")}</h2>
              <span className="muted">
                {t(
                  "Приблизно · відкриті прайси постачальників",
                  "Примерно · открытые прайсы поставщиков",
                )}
              </span>
            </div>
            <button
              className="button primary small"
              onClick={() =>
                setPrice({
                  category: "work",
                  id: "price-" + crypto.randomUUID().slice(0, 8),
                  name: "",
                  nameRU: "",
                  unit: "pcs",
                  cents: 0,
                  areaMM2: 0,
                  lengthMM: 0,
                  source: "",
                  checked: new Date().toISOString().slice(0, 10),
                  approximate: true,
                })
              }
            >
              <Plus size={16} />
              {t("Додати позицію", "Добавить позицию")}
            </button>
          </div>
          <div className="order-toolbar">
            <div className="search-field">
              <Search size={17} />
              <input
                aria-label={t("Пошук цін", "Поиск цен")}
                placeholder={t(
                  "Матеріал або фурнітура…",
                  "Материал или фурнитура…",
                )}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
          <div className="table-scroll">
            <table className="estimate-table price-table">
              <thead>
                <tr>
                  <th>{t("Позиція", "Позиция")}</th>
                  <th>{t("Приблизна ціна, грн", "Примерная цена, грн")}</th>
                  <th>{t("Одиниця", "Единица")}</th>
                  <th>{t("Перевірено", "Проверено")}</th>
                  <th>{t("Джерело", "Источник")}</th>
                </tr>
              </thead>
              <tbody>
                {s.prices
                  .filter((p) =>
                    (p.name + " " + p.nameRU)
                      .toLowerCase()
                      .includes(search.toLowerCase()),
                  )
                  .map((p) => (
                    <tr key={p.id}>
                      <td>
                        <button
                          className="price-name"
                          onClick={() => setPrice({ ...p })}
                        >
                          {name(p)}
                        </button>
                        <small>{p.id}</small>
                      </td>
                      <td>
                        <input
                          aria-label={name(p)}
                          type="number"
                          min="0.01"
                          max="1000000"
                          step="0.01"
                          value={p.cents / 100}
                          onChange={(e) =>
                            patch({
                              prices: s.prices.map((x) =>
                                x.id === p.id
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
                      </td>
                      <td>
                        {
                          (
                            {
                              sheet: t("лист", "лист"),
                              length: t("планка", "планка"),
                              pcs: t("шт.", "шт."),
                              m: "м",
                              set: t("компл.", "компл."),
                            } as Record<string, string>
                          )[p.unit]
                        }
                      </td>
                      <td>{p.checked}</td>
                      <td>
                        {p.source ? (
                          <a
                            href={p.source}
                            target="_blank"
                            rel="noreferrer"
                            className="text-link"
                          >
                            {t("Прайс", "Прайс")}
                            <ArrowUpRight size={14} />
                          </a>
                        ) : (
                          <span className="muted">
                            {t("Власна ціна", "Своя цена")}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {tab === "templates" && (
        <section className="panel">
          <div className="panel-title">
            <div>
              <h2>{t("Бібліотека модулів", "Библиотека модулей")}</h2>
              <span className="muted">
                {t(
                  "Типові розміри та наповнення нових модулів",
                  "Типовые размеры и наполнение новых модулей",
                )}
              </span>
            </div>
          </div>
          <div className="table-scroll">
            <table className="estimate-table template-table">
              <thead>
                <tr>
                  <th>{t("Модуль", "Модуль")}</th>
                  {[
                    "Ш, мм",
                    "В, мм",
                    "Г, мм",
                    t("Полиці", "Полки"),
                    t("Двері", "Двери"),
                    t("Шухляди", "Ящики"),
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {s.templates.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <strong>{name(m)}</strong>
                    </td>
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
                      <td key={key}>
                        <input
                          aria-label={name(m) + " " + key}
                          type="number"
                          min={i < 3 ? 100 : 0}
                          max={[3000, 3200, 1200, 20, 6, 10][i]}
                          value={m[key]}
                          onChange={(e) =>
                            patch({
                              templates: s.templates.map((x) =>
                                x.id === m.id
                                  ? { ...x, [key]: Number(e.target.value) }
                                  : x,
                              ),
                            })
                          }
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {tab === "packages" && (
        <div className="comparison-grid">
          {s.packages.map((p, i) => (
            <section
              key={p.id}
              className={"panel padded " + (i === 1 ? "package-highlight" : "")}
            >
              <span className="eyebrow">0{i + 1}</span>
              <h2>{name(p)}</h2>
              {(["board", "facade", "hinge", "slide", "counter"] as const).map(
                (key, j) => (
                  <Field
                    key={key}
                    label={
                      [
                        t("Корпус", "Корпус"),
                        t("Фасади", "Фасады"),
                        t("Петлі", "Петли"),
                        t("Напрямні", "Направляющие"),
                        t("Стільниця", "Столешница"),
                      ][j]
                    }
                  >
                    <select
                      value={p[key]}
                      onChange={(e) =>
                        patch({
                          packages: s.packages.map((x) =>
                            x.id === p.id ? { ...x, [key]: e.target.value } : x,
                          ),
                        })
                      }
                    >
                      {s.prices
                        .filter((x) =>
                          ["board", "facade"].includes(key)
                            ? x.category === "board"
                            : key === "counter"
                              ? x.category === "counter"
                              : key === "hinge"
                                ? x.category === "hinge"
                                : x.category === "slide",
                        )
                        .map((x) => (
                          <option key={x.id} value={x.id}>
                            {name(x)}
                          </option>
                        ))}
                    </select>
                  </Field>
                ),
              )}
            </section>
          ))}
        </div>
      )}
      {tab === "staff" && (
        <section className="panel">
          <div className="panel-title">
            <div>
              <h2>{t("Команда майстерні", "Команда мастерской")}</h2>
              <span className="muted">
                {t(
                  "Окремий доступ та історія дій кожного",
                  "Отдельный доступ и история действий каждого",
                )}
              </span>
            </div>
            <button
              className="button primary small"
              onClick={() => {
                setError("");
                setStaffModal(true);
              }}
            >
              <UserPlus size={16} />
              {t("Додати менеджера", "Добавить менеджера")}
            </button>
          </div>
          <div className="staff-list">
            {staff.map((u) => (
              <div key={u.id} className="staff-item">
                <div className="avatar">{u.name.slice(0, 1)}</div>
                <div>
                  <strong>{u.name}</strong>
                  <small>{u.email}</small>
                </div>
                <span className="tag">
                  {u.role === "owner"
                    ? t("Власник", "Владелец")
                    : t("Менеджер", "Менеджер")}
                </span>
                <span
                  className={"staff-active " + (!u.active ? "disabled" : "")}
                >
                  <span />
                  {u.active
                    ? t("Активний", "Активен")
                    : t("Вимкнено", "Отключён")}
                </span>
                {u.role !== "owner" && (
                  <button
                    className="button ghost small"
                    onClick={() => {
                      setEditUser({ ...u });
                      setPassword("");
                      setError("");
                    }}
                  >
                    {t("Доступ", "Доступ")}
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
      {tab === "telegram" && (
        <section className="panel padded telegram-panel">
          <span className="stat-icon blue">
            <Send size={24} />
          </span>
          <h2>
            {t("Майстерня завжди на зв’язку", "Мастерская всегда на связи")}
          </h2>
          <p className="muted">
            {t(
              "Нові заявки та зміни статусів надходять у ваш Telegram-чат.",
              "Новые заявки и изменения статусов приходят в ваш Telegram-чат.",
            )}
          </p>
          <div className={"notice " + (!configured ? "notice-warning" : "")}>
            {configured ? (
              <>
                <Check size={18} />
                {t("Токен бота підключений", "Токен бота подключён")}
              </>
            ) : (
              t(
                "Додайте TELEGRAM_BOT_TOKEN у .env та перезапустіть бэкенд. Токен не зберігається в браузері.",
                "Добавьте TELEGRAM_BOT_TOKEN в .env и перезапустите бэкенд. Токен не сохраняется в браузере.",
              )
            )}
          </div>
          <Field label="Chat ID">
            <input
              maxLength={50}
              value={s.telegramChat}
              placeholder="-100…"
              onChange={(e) => patch({ telegramChat: e.target.value })}
            />
          </Field>
          <CheckField
            label={t(
              "Сповіщати про нові заявки та статуси",
              "Уведомлять о новых заявках и статусах",
            )}
            checked={s.telegramEnabled}
            onChange={(telegramEnabled) => patch({ telegramEnabled })}
          />
          <div className="notification-counts">
            <span>
              {t("У черзі", "В очереди")}:{" "}
              <strong>{notification.pending}</strong>
            </span>
            <span>
              {t("Після 8 невдалих спроб", "После 8 неудачных попыток")}:{" "}
              <strong>{notification.failed}</strong>
            </span>
          </div>
          <p className="muted">
            {t(
              "Повідомлення повторюються автоматично при тимчасових помилках. Створення заявки не залежить від Telegram.",
              "Сообщения повторяются автоматически при временных ошибках. Создание заявки не зависит от Telegram.",
            )}
          </p>
        </section>
      )}
      {price && (
        <Modal
          title={t("Позиція прайсу", "Позиция прайса")}
          onClose={() => setPrice(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (s.prices.some((p) => p.id === price.id))
                patch({
                  prices: s.prices.map((p) => (p.id === price.id ? price : p)),
                });
              else patch({ prices: [...s.prices, price] });
              setPrice(null);
            }}
          >
            <Field label={t("Категорія", "Категория")}>
              <select
                value={price.category}
                onChange={(e) => {
                  const category = e.target.value;
                  const units: Record<string, string> = {
                    board: "sheet",
                    back: "sheet",
                    counter: "length",
                    hinge: "pcs",
                    slide: "set",
                    sliding: "set",
                    edge: "m",
                    processing: "m",
                    work: "pcs",
                  };
                  setPrice({ ...price, category, unit: units[category] });
                }}
              >
                {[
                  [
                    "board",
                    t("Плити корпусу та фасадів", "Плиты корпуса и фасадов"),
                  ],
                  ["back", t("Задні стінки", "Задние стенки")],
                  ["counter", t("Стільниці", "Столешницы")],
                  ["hinge", t("Петлі", "Петли")],
                  ["slide", t("Напрямні шухляд", "Направляющие ящиков")],
                  ["sliding", t("Розсувні системи", "Раздвижные системы")],
                  ["edge", t("Крайка", "Кромка")],
                  ["processing", t("Обробка", "Обработка")],
                  ["work", t("Роботи", "Работы")],
                ].map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("Назва українською", "Название на украинском")}>
              <input
                required
                maxLength={300}
                value={price.name}
                onChange={(e) => setPrice({ ...price, name: e.target.value })}
              />
            </Field>
            <Field label={t("Назва російською", "Название на русском")}>
              <input
                required
                maxLength={300}
                value={price.nameRU}
                onChange={(e) => setPrice({ ...price, nameRU: e.target.value })}
              />
            </Field>
            <div className="form-grid">
              <Field label={t("Приблизна ціна, грн", "Примерная цена, грн")}>
                <input
                  required
                  type="number"
                  min="0.01"
                  max="1000000"
                  step="0.01"
                  value={price.cents / 100}
                  onChange={(e) =>
                    setPrice({
                      ...price,
                      cents: Math.round(Number(e.target.value) * 100),
                    })
                  }
                />
              </Field>
              <Field label={t("Одиниця", "Единица")}>
                <select
                  value={price.unit}
                  onChange={(e) => setPrice({ ...price, unit: e.target.value })}
                >
                  {[
                    ["pcs", t("Штука", "Штука")],
                    ["set", t("Комплект", "Комплект")],
                    ["m", t("Погонний метр", "Погонный метр")],
                    ["sheet", t("Лист", "Лист")],
                    ["length", t("Ціла планка", "Целая планка")],
                  ].map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
              </Field>
              {price.unit === "sheet" && (
                <Field label={t("Площа листа, м²", "Площадь листа, м²")}>
                  <input
                    required
                    type="number"
                    min="0.01"
                    max="100"
                    step="0.0001"
                    value={price.areaMM2 / 1000000}
                    onChange={(e) =>
                      setPrice({
                        ...price,
                        areaMM2: Math.round(Number(e.target.value) * 1000000),
                      })
                    }
                  />
                </Field>
              )}
              {price.unit === "length" && (
                <Field label={t("Довжина планки, мм", "Длина планки, мм")}>
                  <input
                    required
                    type="number"
                    min="1"
                    max="20000"
                    value={price.lengthMM}
                    onChange={(e) =>
                      setPrice({ ...price, lengthMM: Number(e.target.value) })
                    }
                  />
                </Field>
              )}
              <Field label={t("Дата перевірки", "Дата проверки")}>
                <input
                  type="date"
                  value={price.checked}
                  onChange={(e) =>
                    setPrice({ ...price, checked: e.target.value })
                  }
                />
              </Field>
            </div>
            <Field label={t("Джерело ціни (HTTPS)", "Источник цены (HTTPS)")}>
              <input
                type="url"
                value={price.source}
                onChange={(e) => setPrice({ ...price, source: e.target.value })}
              />
            </Field>
            <button className="button primary full">
              <Check size={16} />
              {t("Застосувати", "Применить")}
            </button>
          </form>
        </Modal>
      )}
      {staffModal && (
        <Modal
          title={t("Новий менеджер", "Новый менеджер")}
          onClose={() => setStaffModal(false)}
        >
          <form onSubmit={createStaff}>
            {error && <div className="error">{error}</div>}
            <Field label={t("Ім’я", "Имя")}>
              <input
                required
                maxLength={120}
                value={staffInput.name}
                onChange={(e) =>
                  setStaffInput({ ...staffInput, name: e.target.value })
                }
              />
            </Field>
            <Field label="Email">
              <input
                type="email"
                required
                value={staffInput.email}
                onChange={(e) =>
                  setStaffInput({ ...staffInput, email: e.target.value })
                }
              />
            </Field>
            <Field
              label={t("Пароль (12–72 символи)", "Пароль (12–72 символа)")}
            >
              <input
                type="password"
                required
                minLength={12}
                maxLength={72}
                autoComplete="new-password"
                value={staffInput.password}
                onChange={(e) =>
                  setStaffInput({ ...staffInput, password: e.target.value })
                }
              />
            </Field>
            <button disabled={busy} className="button primary full">
              <UserPlus size={16} />
              {t("Створити обліковий запис", "Создать аккаунт")}
            </button>
          </form>
        </Modal>
      )}
      {editUser && (
        <Modal title={editUser.name} onClose={() => setEditUser(null)}>
          <form onSubmit={updateStaff}>
            {error && <div className="error">{error}</div>}
            <CheckField
              label={t("Дозволити вхід", "Разрешить вход")}
              checked={editUser.active}
              onChange={(active) => setEditUser({ ...editUser, active })}
            />
            <Field
              label={t(
                "Новий пароль (необов’язково)",
                "Новый пароль (необязательно)",
              )}
            >
              <input
                type="password"
                minLength={12}
                maxLength={72}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </Field>
            <p className="muted">
              {t(
                "Поточні сесії менеджера буде завершено.",
                "Текущие сессии менеджера будут завершены.",
              )}
            </p>
            <button className="button primary full" disabled={busy}>
              {t("Зберегти доступ", "Сохранить доступ")}
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
