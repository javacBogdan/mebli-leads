import { ArrowUpRight, MoveRight } from "lucide-react";
import { useApp } from "../../app/context";
import { InteriorPhoto } from "../../shared/InteriorPhoto";

export default function StudioBanner() {
  const { t, catalog } = useApp();
  return (
    <section className="studio-banner">
      <div className="studio-banner-copy">
        <span className="eyebrow">
          {catalog?.workshop ?? "Mebli"} · {catalog?.address || t("МЕБЛІ НА ЗАМОВЛЕННЯ", "МЕБЕЛЬ НА ЗАКАЗ")}
        </span>
        <h2>
          {t(
            "Гарні меблі починаються\nз продуманих деталей.",
            "Красивая мебель начинается\nс продуманных деталей.",
          )}
        </h2>
        <p>
          {t(
            "Зберіть ідею клієнта в пропозицію, яку легко обрати.",
            "Соберите идею клиента в предложение, которое легко выбрать.",
          )}
        </p>
        <div className="workflow-links">
          <a href="#/new">
            <span>01</span>
            {t("Заявка", "Заявка")}
            <MoveRight size={17} />
          </a>
          <a href="#/configurator">
            <span>02</span>
            {t("Розрахунок", "Расчёт")}
            <MoveRight size={17} />
          </a>
          <a href="#/proposals">
            <span>03</span>
            {t("Пропозиція", "Предложение")}
            <ArrowUpRight size={17} />
          </a>
        </div>
      </div>
      <div className="studio-banner-image">
        <InteriorPhoto eager />
        <span className="photo-caption">
          {t(
            "Натуральні матеріали. Ваші рішення.",
            "Натуральные материалы. Ваши решения.",
          )}
        </span>
      </div>
    </section>
  );
}
