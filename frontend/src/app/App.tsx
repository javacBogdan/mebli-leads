import { useCallback, useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  FileText,
  Layers3,
  Leaf,
  LogOut,
  PanelLeftClose,
  Plus,
  Settings as SettingsIcon,
  X,
} from "lucide-react";
import { AppContext, errorText } from "./context";
import type { Lang, Order, Settings, User } from "../shared/types";
import { api, navigate, post } from "../shared/api";
import { Brand, Empty, Language, Spinner } from "../shared/ui";
import { InteriorPhoto as FurnitureScene } from "../shared/InteriorPhoto";
import Orders from "../features/orders/Orders";
import Intake from "../features/intake/Intake";
import OrderEditor from "../features/configurator/OrderEditor";
import SettingsPage from "../features/settings/Settings";

export default function App() {
  const [lang, setLanguage] = useState<Lang>(() =>
    localStorage.getItem("mebli-language") === "ru" ? "ru" : "uk",
  );
  const [user, setUser] = useState<User | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [catalog, setCatalog] = useState<Settings | null>(null);
  const [staff, setStaff] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingData, setLoadingData] = useState(false);
  const [route, setRoute] = useState(location.hash.slice(1) || "/orders");
  const [toast, setToast] = useState<{
    message: string;
    error: boolean;
  } | null>(null);
  const [globalError, setGlobalError] = useState("");
  const [sidebar, setSidebar] = useState(false);
  const t = useCallback(
    (uk: string, ru: string) => (lang === "uk" ? uk : ru),
    [lang],
  );
  const setLang = (v: Lang) => {
    setLanguage(v);
    localStorage.setItem("mebli-language", v);
    document.documentElement.lang = v;
  };
  const notify = useCallback((message: string, error = false) => {
    setToast({ message, error });
  }, []);
  const refresh = useCallback(async () => {
    const [o, c, s] = await Promise.all([
      api<Order[]>("/orders"),
      api<Settings>("/catalog"),
      api<User[]>("/staff"),
    ]);
    setOrders(o);
    setCatalog(c);
    setStaff(s);
    setGlobalError("");
  }, []);
  useEffect(() => {
    const listener = () => {
      setRoute(location.hash.slice(1) || "/orders");
      setSidebar(false);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", listener);
    api<User>("/auth/me")
      .then(setUser)
      .catch((e) => {
        if (e.status !== 401) setGlobalError(errorText(e, lang));
      })
      .finally(() => setLoading(false));
    return () => window.removeEventListener("hashchange", listener);
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  useEffect(() => {
    if (!user) return;
    setLoadingData(true);
    refresh()
      .catch((e) => setGlobalError(errorText(e, lang)))
      .finally(() => setLoadingData(false));
  }, [user, refresh]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(id);
  }, [toast]);
  useEffect(() => {
    if (!user) return;
    const id = setInterval(() => {
      if (!document.hidden) refresh().catch(() => {});
    }, 60000);
    return () => clearInterval(id);
  }, [user, refresh]);
  async function logout() {
    try {
      await post("/auth/logout", {});
      setUser(null);
      setOrders([]);
      setCatalog(null);
    } catch (e) {
      notify(errorText(e, lang), true);
    }
  }
  const isPublic = route === "/request";
  const section = route.startsWith("/settings")
    ? "settings"
    : route.startsWith("/configurator")
      ? "configurator"
      : route.startsWith("/proposals")
        ? "proposals"
        : "orders";
  const nav = [
    {
      id: "orders",
      path: "/orders",
      label: t("Замовлення", "Заказы"),
      icon: ClipboardList,
    },
    {
      id: "configurator",
      path: "/configurator",
      label: t("Конфігуратор", "Конфигуратор"),
      icon: Layers3,
    },
    {
      id: "proposals",
      path: "/proposals",
      label: t("Пропозиції", "Предложения"),
      icon: FileText,
    },
    {
      id: "settings",
      path: "/settings",
      label: t("Налаштування", "Настройки"),
      icon: SettingsIcon,
    },
  ];
  const orderID = route.match(/^\/orders\/([^/]+)/)?.[1];
  const selectedID = route.split("/")[2];
  const currentSection = nav.find((n) => n.id === section)!;
  const ctx = {
    lang,
    t,
    setLang,
    user,
    orders,
    catalog,
    staff,
    refresh,
    notify,
    onLogin: setUser,
  };
  return (
    <AppContext.Provider value={ctx}>
      {isPublic ? (
        <Intake />
      ) : loading ? (
        <div className="boot-screen">
          <Brand />
          <Spinner />
        </div>
      ) : !user ? (
        <Login error={globalError} />
      ) : (
        <div className="app-shell">
          <aside className={"sidebar " + (sidebar ? "open" : "")}>
            <div className="sidebar-brand">
              <Brand />
              <button
                aria-label={t("Закрити меню", "Закрыть меню")}
                className="icon-button mobile-close"
                onClick={() => setSidebar(false)}
              >
                <X size={20} />
              </button>
            </div>
            <div className="workspace-switch">
              <span className="workspace-avatar">
                {catalog?.workshop.slice(0, 1) ?? "M"}
              </span>
              <div>
                <strong>{catalog?.workshop ?? "Mebli Studio"}</strong>
                <small>
                  {t("Простір майстерні", "Пространство мастерской")}
                </small>
              </div>
              <ChevronDown size={14} />
            </div>
            <div className="nav-label">
              {t("РОБОЧИЙ ПРОСТІР", "РАБОЧЕЕ ПРОСТРАНСТВО")}
            </div>
            <nav>
              {nav.map((n) => (
                <a
                  href={"#" + n.path}
                  key={n.id}
                  className={"nav-item " + (n.id === section ? "active" : "")}
                >
                  <n.icon size={19} />
                  <span>{n.label}</span>
                  {n.id === "orders" &&
                    orders.filter((o) => o.status === "new").length > 0 && (
                      <span className="nav-badge">
                        {orders.filter((o) => o.status === "new").length}
                      </span>
                    )}
                </a>
              ))}
            </nav>
            <div className="sidebar-bottom">
              <div className="sidebar-note">
                <span className="note-leaf">
                  <Leaf size={22} />
                </span>
                <strong>
                  {t("Від ідеї до пропозиції.", "От идеи до предложения.")}
                </strong>
                <p>
                  {t(
                    "Усе, що потрібно вашій майстерні, поруч.",
                    "Всё, что нужно вашей мастерской, рядом.",
                  )}
                </p>
                <a href="#/request">
                  {t("Форма для клієнта", "Форма для клиента")}
                  <ArrowUpRight size={15} />
                </a>
              </div>
              <div className="sidebar-user">
                <span className="avatar">{user.name.slice(0, 1)}</span>
                <div>
                  <strong>{user.name}</strong>
                  <small>
                    {user.role === "owner"
                      ? t("Власник майстерні", "Владелец мастерской")
                      : t("Менеджер", "Менеджер")}
                  </small>
                </div>
                <button
                  className="icon-button"
                  aria-label={t("Вийти", "Выйти")}
                  onClick={logout}
                >
                  <LogOut size={17} />
                </button>
              </div>
            </div>
          </aside>
          {sidebar && (
            <div className="sidebar-scrim" onClick={() => setSidebar(false)} />
          )}
          <div className="main-shell">
            <header className="topbar">
              <div className="breadcrumb">
                <button
                  className="icon-button"
                  aria-label={t("Меню", "Меню")}
                  onClick={() => setSidebar(!sidebar)}
                >
                  <PanelLeftClose size={18} />
                </button>
                <span>{t("Робочий простір", "Рабочее пространство")}</span>
                <ChevronRight size={13} />
                <strong>{currentSection.label}</strong>
              </div>
              <div className="topbar-actions">
                <span className="today-date">
                  {new Intl.DateTimeFormat(lang === "uk" ? "uk-UA" : "ru-UA", {
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                    timeZone: "Europe/Kyiv",
                  }).format(new Date())}
                </span>
                <Language />
                <button
                  className="notification-button"
                  aria-label={t("Нові заявки", "Новые заявки")}
                  onClick={() => {
                    navigate("/orders");
                    notify(
                      t("Нових заявок: ", "Новых заявок: ") +
                        orders.filter((o) => o.status === "new").length,
                    );
                  }}
                >
                  <Bell size={19} />
                  {orders.some((o) => o.status === "new") && <i />}
                </button>
                <span className="avatar topbar-avatar">
                  {user.name.slice(0, 1)}
                </span>
              </div>
            </header>
            <main className="main-content">
              {globalError && (
                <div className="error">
                  <span>{globalError}</span>
                  <button
                    className="text-link"
                    onClick={() =>
                      refresh().catch((e) => setGlobalError(errorText(e, lang)))
                    }
                  >
                    {t("Повторити", "Повторить")}
                  </button>
                </div>
              )}
              {loadingData ? (
                <Spinner />
              ) : route === "/new" ? (
                <Intake manual />
              ) : orderID ? (
                <OrderEditor key={orderID} id={orderID} />
              ) : section === "settings" ? (
                <SettingsPage />
              ) : section === "orders" ? (
                <Orders />
              ) : selectedID ? (
                <OrderEditor
                  key={selectedID}
                  id={selectedID}
                  initialTab={
                    section === "configurator" ? "configurator" : "proposal"
                  }
                />
              ) : (
                <ChooseOrder section={section} />
              )}
            </main>
            <footer className="app-footer">
              <span>
                mebli. ·{" "}
                {t("Створюйте з упевненістю", "Создавайте с уверенностью")}
              </span>
              <span>
                <span className="online-dot" />
                {t("Простір вашої майстерні", "Пространство вашей мастерской")}
              </span>
            </footer>
          </div>
        </div>
      )}
      {toast && (
        <div
          className={"toast " + (toast.error ? "toast-error" : "")}
          role="status"
        >
          <Check size={18} />
          {toast.message}
          <button
            className="icon-button"
            aria-label="Close"
            onClick={() => setToast(null)}
          >
            <X size={15} />
          </button>
        </div>
      )}
    </AppContext.Provider>
  );
}
function Login({ error }: { error: string }) {
  const { t, lang, onLogin } = useContextHelper();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setLocalError("");
    try {
      onLogin(await post<User>("/auth/login", { email, password }));
    } catch (e) {
      setLocalError(errorText(e, lang));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="login-page">
      <header className="public-header">
        <Brand />
        <Language />
      </header>
      <main className="login-layout">
        <section className="login-story">
          <FurnitureScene eager />
          <span className="eyebrow">
            {t("ПРОСТІР ВАШОЇ МАЙСТЕРНІ", "ПРОСТРАНСТВО ВАШЕЙ МАСТЕРСКОЙ")}
          </span>
          <h1>
            {t(
              "Майстерність — ваша.\nРутина — наша.",
              "Мастерство — ваше.\nРутина — наша.",
            )}
          </h1>
          <p>
            {t(
              "Заявки, розрахунки та красиві пропозиції.\nВ одному продуманому просторі.",
              "Заявки, расчёты и красивые предложения.\nВ одном продуманном пространстве.",
            )}
          </p>
          <div className="login-story-footer">
            <span>01 / 03</span>
            <div>
              <i />
              <i />
              <i />
            </div>
            <span>{t("Від ідеї до меблів", "От идеи до мебели")}</span>
          </div>
        </section>
        <section className="login-form-container">
          <div className="login-form">
            <span className="stat-icon green">
              <Leaf size={23} />
            </span>
            <h2>{t("Раді бачити вас знову", "Рады видеть вас снова")}</h2>
            <p>
              {t(
                "Увійдіть, щоб продовжити створювати.",
                "Войдите, чтобы продолжить создавать.",
              )}
            </p>
            <form onSubmit={submit}>
              <label className="field">
                <span>{t("Електронна пошта", "Электронная почта")}</span>
                <input
                  required
                  type="email"
                  autoComplete="username"
                  placeholder="you@workshop.ua"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <label className="field">
                <span>{t("Пароль", "Пароль")}</span>
                <input
                  required
                  type="password"
                  autoComplete="current-password"
                  placeholder={t("Ваш пароль", "Ваш пароль")}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
              {(localError || error) && (
                <div className="error" role="alert">
                  {localError || error}
                </div>
              )}
              <button className="button primary full" disabled={busy}>
                {busy
                  ? t("Входимо…", "Входим…")
                  : t("Увійти до майстерні", "Войти в мастерскую")}
                <ArrowRight size={17} />
              </button>
            </form>
            <div className="login-divider" />
            <p className="login-client-hint">
              {t("Шукаєте меблі для себе?", "Ищете мебель для себя?")}
            </p>
            <a className="text-link" href="#/request">
              {t("Отримати приблизний розрахунок", "Получить примерный расчёт")}
              <ArrowUpRight size={16} />
            </a>
            <small className="access-hint">
              {t(
                "Доступ співробітнику надає власник майстерні.",
                "Доступ сотруднику предоставляет владелец мастерской.",
              )}
            </small>
          </div>
        </section>
      </main>
    </div>
  );
}
import { useApp as useContextHelper } from "./context";
function ChooseOrder({ section }: { section: string }) {
  const { orders, t } = useContextHelper();
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="section-kicker">
            {t("НАСТУПНИЙ КРОК ВАШОГО ПРОЄКТУ", "СЛЕДУЮЩИЙ ШАГ ВАШЕГО ПРОЕКТА")}
          </div>
          <h1>
            {section === "configurator"
              ? t("Конфігуратор", "Конфигуратор")
              : t("Комерційні пропозиції", "Коммерческие предложения")}
          </h1>
          <p>
            {t(
              "Оберіть замовлення, з яким хочете працювати.",
              "Выберите заказ, с которым хотите работать.",
            )}
          </p>
        </div>
      </div>
      <div className="panel">
        {orders.length ? (
          <div className="order-chooser">
            {orders.map((o) => (
              <button
                key={o.id}
                onClick={() => navigate("/" + section + "/" + o.id)}
              >
                <span className="document-icon">
                  <FileText size={22} />
                </span>
                <div>
                  <strong>{o.name}</strong>
                  <small>
                    #{String(o.number).padStart(4, "0")} ·{" "}
                    {o.brief.kind === "kitchen"
                      ? t("Кухня", "Кухня")
                      : t("Шафа", "Шкаф")}
                  </small>
                </div>
                <ChevronRight size={18} />
              </button>
            ))}
          </div>
        ) : (
          <Empty
            title={t("Почніть із замовлення", "Начните с заказа")}
            text={t(
              "Спочатку додайте клієнта та параметри меблів.",
              "Сначала добавьте клиента и параметры мебели.",
            )}
            action={
              <button
                className="button primary"
                onClick={() => navigate("/new")}
              >
                <Plus size={16} />
                {t("Створити замовлення", "Создать заказ")}
              </button>
            }
          />
        )}
      </div>
    </>
  );
}
