import { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  CheckCheck,
  ChevronRight,
  Clock3,
  Copy,
  FileText,
  LayoutGrid,
  List,
  Plus,
  Search,
  SlidersHorizontal,
  Wallet,
} from "lucide-react";
import { useApp } from "../../app/context";
import { date, money, navigate, numberLabel } from "../../shared/api";
import { Empty, Status, statusOrder, useStatus } from "../../shared/ui";
import { InteriorPhoto as FurnitureScene } from "../../shared/InteriorPhoto";
import StudioBanner from "./StudioBanner";
import type { Order } from "../../shared/types";

const selectedPrice = (o: Order) => (o.variants?.find(v => v.input.id === o.brief.tier) ?? o.variants?.[1] ?? o.variants?.[0])?.totalCents ?? o.estimate.maxCents;

export default function Orders() {
  const { orders, staff, lang, t, notify } = useApp();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [kind, setKind] = useState("all");
  const [view, setView] = useState("list");
  const [demoOnly, setDemoOnly] = useState(true);
  const visible = useMemo(() => demoOnly && orders.some(o => o.demo) ? orders.filter(o => o.demo) : orders, [orders, demoOnly]);
  const label = useStatus();
  const filtered = useMemo(
    () =>
      visible.filter(
        (o) =>
          (status === "all" || o.status === status) &&
          (kind === "all" || o.brief.kind === kind) &&
          `${o.name} ${o.phone} ${o.number} ${o.brief.notes}`
            .toLowerCase()
            .includes(search.toLowerCase()),
      ),
    [visible, status, kind, search],
  );
  const active = visible.filter(
    (o) => !["approved", "declined"].includes(o.status),
  );
  const ready = visible.filter((o) => ["proposal", "sent"].includes(o.status));
  const approved = visible.filter((o) => o.status === "approved");
  const value = active.reduce(
    (a, o) =>
      a +
      selectedPrice(o),
    0,
  );
  const stats = [
    {
      icon: LayoutGrid,
      label: t("Активні проєкти", "Активные проекты"),
      value: active.length,
      caption: t("У роботі майстерні", "В работе мастерской"),
      color: "green",
    },
    {
      icon: FileText,
      label: t("Пропозиції клієнтам", "Предложения клиентам"),
      value: ready.length,
      caption: t("Готові та надіслані КП", "Готовые и отправленные КП"),
      color: "sand",
    },
    {
      icon: Wallet,
      label: t("Потенціал замовлень", "Потенциал заказов"),
      value: money(value, lang),
      caption: t("За активними проєктами", "По активным проектам"),
      color: "sage",
    },
    {
      icon: CheckCheck,
      label: t("Погоджені проєкти", "Согласованные проекты"),
      value: approved.length,
      caption: t("Готові до наступного кроку", "Готовы к следующему шагу"),
      color: "blue",
    },
  ];
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(
        location.origin + location.pathname + "#/request",
      );
      notify(
        t("Посилання на форму скопійовано", "Ссылка на форму скопирована"),
      );
    } catch {
      notify(
        t(
          "Форма доступна за адресою #/request",
          "Форма доступна по адресу #/request",
        ),
      );
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="section-kicker">
            {t(
              "ВАША МАЙСТЕРНЯ В ОДНОМУ МІСЦІ",
              "ВАША МАСТЕРСКАЯ В ОДНОМ МЕСТЕ",
            )}
          </div>
          <h1>
            {t("Замовлення", "Заказы")}
            <span className="heading-count">{visible.length}</span>
          </h1>
          <p>
            {t(
              "Від першої ідеї клієнта до готової пропозиції.",
              "От первой идеи клиента до готового предложения.",
            )}
          </p>
        </div>
        <button className="button primary" onClick={() => navigate("/new")}>
          <Plus size={18} />
          {t("Нове замовлення", "Новый заказ")}
        </button>
      </div>
      <StudioBanner />
      {orders.some(o => o.demo) && <div className="portfolio-note"><div><strong>{t("Майстерня в Полтаві · портфоліо", "Мастерская в Полтаве · портфолио")}</strong><span>{t("Три демонстраційні історії: від першого звернення до погодженої комплектації. Контакти приховано.", "Три демонстрационные истории: от первого обращения до согласованной комплектации. Контакты скрыты.")}</span></div><label><input type="checkbox" checked={demoOnly} onChange={e => setDemoOnly(e.target.checked)} />{t("Лише демопроєкти", "Только демопроекты")}</label></div>}
      <div className="stats-grid">
        {stats.map((s) => (
          <article className="stat-card" key={s.label}>
            <div className="stat-top">
              <span>{s.label}</span>
              <span className={"stat-icon " + s.color}>
                <s.icon size={17} />
              </span>
            </div>
            <strong>{s.value}</strong>
            <small>{s.caption}</small>
          </article>
        ))}
      </div>
      <div className="workspace-columns">
        <section className="orders-panel panel">
          <div className="panel-title">
            <div>
              <h2>{t("Усі проєкти", "Все проекты")}</h2>
              <span className="muted">
                {t(
                  "Кожен простір має свою історію",
                  "У каждого пространства своя история",
                )}
              </span>
            </div>
            <div className="view-switch">
              <button
                aria-label={t("Список", "Список")}
                className={view === "list" ? "selected" : ""}
                onClick={() => setView("list")}
              >
                <List size={17} />
              </button>
              <button
                aria-label={t("Картки", "Карточки")}
                className={view === "grid" ? "selected" : ""}
                onClick={() => setView("grid")}
              >
                <LayoutGrid size={16} />
              </button>
            </div>
          </div>
          <div className="order-toolbar">
            <div className="search-field">
              <Search size={17} />
              <input
                aria-label={t("Пошук замовлень", "Поиск заказов")}
                placeholder={t(
                  "Ім’я, телефон або номер…",
                  "Имя, телефон или номер…",
                )}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <label className="select-filter">
              <SlidersHorizontal size={15} />
              <select
                aria-label={t("Тип меблів", "Тип мебели")}
                value={kind}
                onChange={(e) => setKind(e.target.value)}
              >
                <option value="all">{t("Усі меблі", "Вся мебель")}</option>
                <option value="kitchen">{t("Кухні", "Кухни")}</option>
                <option value="wardrobe">{t("Шафи", "Шкафы")}</option>
              </select>
            </label>
          </div>
          <div className="status-tabs">
            <button
              className={status === "all" ? "active" : ""}
              onClick={() => setStatus("all")}
            >
              {t("Усі", "Все")}
              <span>{visible.length}</span>
            </button>
            {["new", "calculation", "sent", "approved"].map((s) => (
              <button
                key={s}
                className={status === s ? "active" : ""}
                onClick={() => setStatus(s)}
              >
                {label(s)}
                <span>{visible.filter((o) => o.status === s).length}</span>
              </button>
            ))}
            <select
              aria-label={t("Інші статуси", "Другие статусы")}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="all">{t("Усі статуси", "Все статусы")}</option>
              {statusOrder.map((s) => (
                <option key={s} value={s}>
                  {label(s)}
                </option>
              ))}
            </select>
          </div>
          {filtered.length === 0 ? (
            <Empty
              title={
                orders.length
                  ? t("Нічого не знайдено", "Ничего не найдено")
                  : t("Місце для першого проєкту", "Место для первого проекта")
              }
              text={
                orders.length
                  ? t(
                      "Змініть пошук або фільтри.",
                      "Измените поиск или фильтры.",
                    )
                  : t(
                      "Додайте замовлення або поділіться формою з клієнтом.",
                      "Добавьте заказ или поделитесь формой с клиентом.",
                    )
              }
              action={
                <button
                  className="button ghost"
                  onClick={() => navigate("/new")}
                >
                  <Plus size={16} />
                  {t("Створити замовлення", "Создать заказ")}
                </button>
              }
            />
          ) : view === "list" ? (
            <div className="table-scroll">
              <table className="orders-table">
                <thead>
                  <tr>
                    <th>{t("ПРОЄКТ / КЛІЄНТ", "ПРОЕКТ / КЛИЕНТ")}</th>
                    <th>{t("СТАТУС", "СТАТУС")}</th>
                    <th>{t("ВАРТІСТЬ", "СТОИМОСТЬ")}</th>
                    <th>
                      {t("ОНОВЛЕНО", "ОБНОВЛЕНО")}
                      <ArrowDown size={11} />
                    </th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((o) => (
                    <tr key={o.id} onClick={() => navigate("/orders/" + o.id)}>
                      <td>
                        <div className="project-cell">
                          <div className={"project-thumb " + o.brief.kind}>
                            <FurnitureScene
                              wardrobe={o.brief.kind === "wardrobe"}
                              src={o.photos[0] ? "/api/v1/photos/" + o.photos[0].id : undefined}
                            />
                          </div>
                          <div>
                            <button
                              className="project-name"
                              onClick={() => navigate("/orders/" + o.id)}
                            >
                              {o.brief.kind === "kitchen"
                                ? t("Кухня", "Кухня")
                                : t("Шафа", "Шкаф")}{" "}
                              · {o.name}
                            </button>
                            <small>
                              {numberLabel(o.number)}
                              {o.demo && <span className="demo-label">ДЕМО</span>}
                              <span>·</span>
                              {o.brief.width} {t("мм", "мм")}
                            </small>
                          </div>
                        </div>
                      </td>
                      <td>
                        <Status value={o.status} />
                      </td>
                      <td>
                        <strong className="table-price">
                          {o.variants?.length
                            ? money(
                                selectedPrice(o),
                                lang,
                              )
                            : o.estimate.supported
                              ? money(o.estimate.maxCents, lang)
                              : "—"}
                        </strong>
                        <small>{t("приблизно", "примерно")}</small>
                      </td>
                      <td>
                        <span>{date(o.updatedAt, lang)}</span>
                        <small>
                          {staff.find((s) => s.id === o.assignee)?.name ??
                            t("Не призначено", "Не назначен")}
                        </small>
                      </td>
                      <td>
                        <ChevronRight size={17} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="project-grid">
              {filtered.map((o) => (
                <button
                  key={o.id}
                  className="project-card"
                  onClick={() => navigate("/orders/" + o.id)}
                >
                  <FurnitureScene wardrobe={o.brief.kind === "wardrobe"} src={o.photos[0] ? "/api/v1/photos/" + o.photos[0].id : undefined} />
                  <div>
                    <Status value={o.status} />
                    <h3>{o.name}</h3>
                    <p>
                      {numberLabel(o.number)} · {o.brief.width} мм
                    </p>
                    <strong>
                      {o.variants?.[0]
                        ? money(selectedPrice(o), lang)
                        : "—"}
                    </strong>
                    <ArrowUpRight size={19} />
                  </div>
                </button>
              ))}
            </div>
          )}
          <div className="table-footer">
            <span>
              {t("Показано", "Показано")} {filtered.length} {t("із", "из")}{" "}
              {visible.length}
            </span>
            <span>
              <span className="online-dot" />
              {t(
                "Зміни зберігаються в майстерні",
                "Изменения сохраняются в мастерской",
              )}
            </span>
          </div>
        </section>
        <aside className="right-column">
          <div className="client-link-card">
            <div className="eyebrow">{t("МЕНШЕ РУТИНИ", "МЕНЬШЕ РУТИНЫ")}</div>
            <h2>{t("Почніть\nз розмови.", "Начните\nс разговора.")}</h2>
            <p>
              {t(
                "Надішліть клієнту форму. Розміри, побажання та фото одразу потраплять сюди.",
                "Отправьте клиенту форму. Размеры, пожелания и фото сразу попадут сюда.",
              )}
            </p>
            <FurnitureScene />
            <button className="button light" onClick={copyLink}>
              <Copy size={15} />
              {t("Посилання на форму", "Ссылка на форму")}
              <ArrowUpRight size={16} />
            </button>
            <a href="#/request" className="card-secondary">
              {t("Переглянути форму", "Посмотреть форму")}
              <ArrowRight size={14} />
            </a>
          </div>
          <section className="activity-card">
            <div className="panel-title">
              <h3>{t("Останні зміни", "Последние изменения")}</h3>
              <Clock3 size={16} />
            </div>
            {visible
              .flatMap((o) => (o.events ?? []).map((e) => ({ ...e, order: o })))
              .sort((a, b) => b.at.localeCompare(a.at))
              .slice(0, 4)
              .map((e, i) => (
                <button
                  key={i}
                  className="activity-item"
                  onClick={() => navigate("/orders/" + e.order.id)}
                >
                  <span className="activity-dot" />
                  <div>
                    <strong>{e.order.name}</strong>
                    <p>{lang === "uk" ? e.text : e.textRU}</p>
                    <small>
                      {date(e.at, lang)} · {e.actor}
                    </small>
                  </div>
                </button>
              ))}
            {orders.length === 0 && (
              <p className="muted activity-placeholder">
                {t(
                  "Тут з’явиться історія ваших проєктів.",
                  "Здесь появится история ваших проектов.",
                )}
              </p>
            )}
          </section>
          <div className="small-note">
            <LeafIcon />
            {t(
              "Менше таблиць. Більше часу на меблі.",
              "Меньше таблиц. Больше времени на мебель.",
            )}
          </div>
        </aside>
      </div>
    </>
  );
}
function LeafIcon() {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" fill="none">
      <path
        d="M16 3Q2 3 4 13q9 5 12-10ZM4 17l8-10"
        stroke="currentColor"
        strokeWidth="1.3"
      />
    </svg>
  );
}
