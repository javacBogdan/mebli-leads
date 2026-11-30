import { useApp } from "../app/context";

export function InteriorPhoto({
  wardrobe = false,
  className = "",
  eager = false,
  src,
}: {
  wardrobe?: boolean;
  className?: string;
  eager?: boolean;
  src?: string;
}) {
  const { t } = useApp();
  return (
    <img
      className={`interior-photo ${className}`}
      src={src ?? (wardrobe ? "/images/wardrobe.webp" : "/images/kitchen.webp")}
      alt={
        src ? t("Зображення до замовлення", "Изображение к заказу") : wardrobe
          ? t(
              "Шафа на замовлення: натуральний дуб і теплі нейтральні відтінки",
              "Шкаф на заказ: натуральный дуб и тёплые нейтральные оттенки",
            )
          : t(
              "Кухня з натурального дуба зі світлою кам’яною стільницею",
              "Кухня из натурального дуба со светлой каменной столешницей",
            )
      }
      loading={eager ? "eager" : "lazy"}
      decoding="async"
    />
  );
}
