import { createContext, useContext } from "react";
import type { Lang, Order, Settings, User } from "../shared/types";
export interface AppContextType {
  lang: Lang;
  t: (uk: string, ru: string) => string;
  setLang: (v: Lang) => void;
  user: User | null;
  orders: Order[];
  catalog: Settings | null;
  staff: User[];
  refresh: () => Promise<void>;
  notify: (message: string, error?: boolean) => void;
  onLogin: (u: User) => void;
}
export const AppContext = createContext<AppContextType>(null!);
export const useApp = () => useContext(AppContext);
export function errorText(error: unknown, lang: Lang) {
  const code = error instanceof Error ? error.message : "server_error";
  const map: Record<string, [string, string]> = {
    network_error: [
      "Немає зв’язку із сервером. Перевірте підключення.",
      "Нет связи с сервером. Проверьте подключение.",
    ],
    invalid_credentials: [
      "Неправильна пошта або пароль",
      "Неверная почта или пароль",
    ],
    conflict: [
      "Дані вже змінилися. Оновіть сторінку перед збереженням.",
      "Данные уже изменились. Обновите страницу перед сохранением.",
    ],
    rate_limited: [
      "Забагато запитів. Спробуйте через хвилину.",
      "Слишком много запросов. Попробуйте через минуту.",
    ],
    invalid_settings: [
      "Перевірте ціни, одиниці та параметри налаштувань",
      "Проверьте цены, единицы и параметры настроек",
    ],
    invalid_lead: [
      "Перевірте ім’я, телефон та розміри",
      "Проверьте имя, телефон и размеры",
    ],
    invalid_upload: [
      "Не вдалося завантажити файли",
      "Не удалось загрузить файлы",
    ],
    max_5_photos: ["Дозволено до 5 фото", "Допускается до 5 фото"],
    max_10mb_photo: ["Кожне фото — до 10 МБ", "Каждое фото — до 10 МБ"],
    invalid_image_type: [
      "Дозволено JPEG, PNG та WebP",
      "Допускаются JPEG, PNG и WebP",
    ],
    invalid_image: [
      "Фото пошкоджене або надто велике",
      "Фото повреждено или слишком большое",
    ],
    email_exists: [
      "Така пошта вже використовується",
      "Такая почта уже используется",
    ],
    invalid_staff: [
      "Ім’я, пошта та пароль від 12 до 72 символів обов’язкові",
      "Нужны имя, почта и пароль от 12 до 72 символов",
    ],
    unauthorized: ["Увійдіть у свій обліковий запис", "Войдите в свой аккаунт"],
    server_error: [
      "Помилка сервера. Спробуйте ще раз.",
      "Ошибка сервера. Попробуйте ещё раз.",
    ],
  };
  if (code.startsWith("missing price:"))
    return (
      (lang === "uk" ? "Відсутня ціна: " : "Отсутствует цена: ") +
      code.split(": ")[1]
    );
  return (
    map[code]?.[lang === "uk" ? 0 : 1] ??
    (lang === "uk"
      ? "Перевірте параметри розрахунку. "
      : "Проверьте параметры расчёта. ") + code
  );
}
