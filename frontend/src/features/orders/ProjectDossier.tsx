import { ArrowRight, Check, MapPin } from "lucide-react";
import { useApp } from "../../app/context";
import type { Order } from "../../shared/types";
import { InteriorPhoto } from "../../shared/InteriorPhoto";

export default function ProjectDossier({ order, onOpen }: { order: Order; onOpen: (tab: string) => void }) {
  const { t, lang, catalog } = useApp();
  const selected = order.variants.find(v => v.input.id === order.brief.tier) ?? order.variants[1] ?? order.variants[0];
  const priceName = (id: string | undefined) => { const p = catalog?.prices.find(p => p.id === id); return p ? (lang === "uk" ? p.name : p.nameRU) : "—"; };
  const tasks: Record<string, [string, string, string]> = {
    new: ["Уточніть побажання та домовтеся про замір", "Уточните пожелания и договоритесь о замере", "details"],
    clarification: ["Перевірте розміри, комунікації та побажання", "Проверьте размеры, коммуникации и пожелания", "details"],
    calculation: ["Перевірте склад і перерахуйте комплектації", "Проверьте состав и пересчитайте комплектации", "configurator"],
    proposal: ["Порівняйте варіанти та підготуйте PDF клієнту", "Сравните варианты и подготовьте PDF клиенту", "proposal"],
    sent: ["Уточніть рішення клієнта щодо пропозиції", "Уточните решение клиента по предложению", "details"],
    approved: ["Погодьте зразки матеріалів і наступну зустріч", "Согласуйте образцы материалов и следующую встречу", "details"],
    declined: ["Збережіть побажання клієнта для майбутнього звернення", "Сохраните пожелания клиента для будущего обращения", "history"],
  };
  const task = tasks[order.status] ?? tasks.new;
  return <section className="project-dossier">
    <div className="dossier-visual">
      {order.photos[0] ? <img src={"/api/v1/photos/" + order.photos[0].id} alt={order.photos[0].name} /> : <InteriorPhoto wardrobe={order.brief.kind === "wardrobe"} />}
      <span>{order.demo || !order.photos.length ? t("Візуальний орієнтир · не точна модель", "Визуальный ориентир · не точная модель") : t("Матеріали замовлення", "Материалы заказа")}</span>
    </div>
    <div className="dossier-copy">
      <div className="eyebrow"><MapPin size={14} /> {order.demo ? t("ПОЛТАВА · ДЕМОПРОЄКТ", "ПОЛТАВА · ДЕМОПРОЕКТ") : t("ПАСПОРТ ПРОЄКТУ", "ПАСПОРТ ПРОЕКТА")}</div>
      <h2>{t("Наступний крок", "Следующий шаг")}</h2>
      <p>{t(task[0], task[1])}</p>
      <div className="dossier-facts">
        <span><Check size={15} /> {order.brief.width}{order.brief.kind === "kitchen" && order.brief.layout === "l" ? ` × ${order.brief.side}` : ""} {t("мм · ширина", "мм · ширина")}</span>
        <span><Check size={15} /> {order.variants[0]?.input.modules.length ?? 0} {t("модулів у складі", "модулей в составе")}</span>
        <span><Check size={15} /> {order.revision ? t(`Збережено КП v${order.revision}`, `Сохранено КП v${order.revision}`) : t("До контрольного заміру", "До контрольного замера")}</span>
      </div>
      {selected && <div className="dossier-materials">
        <div><span className="material-dot body" /><div><small>{t("Корпус", "Корпус")}</small><strong>{priceName(selected.input.package.board)}</strong></div></div>
        <div><span className="material-dot facade" /><div><small>{t("Фасади", "Фасады")}</small><strong>{priceName(selected.input.package.facade)}</strong></div></div>
        <p>{t("Відтінки умовні. Декор погоджується за фізичним зразком; склад — у конфігураторі.", "Оттенки условные. Декор согласуется по физическому образцу; состав — в конфигураторе.")}</p>
      </div>}
      {order.demo && <small>{t("Демонстраційний сценарій. Імена вигадані, контакти приховано; зображення згенеровані.", "Демонстрационный сценарий. Имена вымышлены, контакты скрыты; изображения сгенерированы.")}</small>}
      <button className="button ghost" onClick={() => { onOpen(task[2]); if (task[2] === "details") document.getElementById("order-details")?.scrollIntoView({behavior:"smooth",block:"start"}); }}>{t("Перейти до роботи", "Перейти к работе")}<ArrowRight size={16} /></button>
      {order.demo && <p className="dossier-context">{lang === "uk" ? order.events.at(-1)?.text : order.events.at(-1)?.textRU}</p>}
    </div>
  </section>;
}

export function ProposalScope() {
  const { t } = useApp();
  return <section className="proposal-scope">
    <div><span className="eyebrow">01 / {t("У РОЗРАХУНКУ", "В РАСЧЁТЕ")}</span><h3>{t("Меблі та роботи", "Мебель и работы")}</h3><p>{t("Модулі зі специфікації, матеріали, фурнітура, обробка, збирання та монтаж. Доставка і знижка показані окремо в розрахунку.", "Модули из спецификации, материалы, фурнитура, обработка, сборка и монтаж. Доставка и скидка показаны отдельно в расчёте.")}</p></div>
    <div><span className="eyebrow">02 / {t("ПОГОДИТИ ОКРЕМО", "СОГЛАСОВАТЬ ОТДЕЛЬНО")}</span><h3>{t("Техніка та додаткові роботи", "Техника и дополнительные работы")}</h3><p>{t("Техніка, мийка, змішувач, підключення комунікацій і декор з референсів не додаються автоматично. Додайте потрібні роботи в поправки та умови КП.", "Техника, мойка, смеситель, подключение коммуникаций и декор с референсов не добавляются автоматически. Добавьте нужные работы в поправки и условия КП.")}</p></div>
    <div><span className="eyebrow">03 / {t("ПЕРЕД ВИРОБНИЦТВОМ", "ПЕРЕД ПРОИЗВОДСТВОМ")}</span><h3>{t("Замір і зразки", "Замер и образцы")}</h3><p>{t("Це попередній розрахунок. Остаточні розміри, декори, строки й ціна погоджуються після контрольного заміру та затвердження специфікації.", "Это предварительный расчёт. Окончательные размеры, декоры, сроки и цена согласуются после контрольного замера и утверждения спецификации.")}</p></div>
  </section>;
}
