export const groups = [
  "Слушалки|Headphones", "Контролери|Controllers", "Колонки|Speakers", "Часовници|Watches",
  "Клавиатури|Keyboards", "Мишки|Mice", "Фотоапарати|Cameras", "Слушалки|Headphones",
  "Романи|Novels", "Конструктори|Building kits", "Стратегии|Strategy", "Осветление|Lighting",
  "Раници|Backpacks", "Фигурки|Figures", "Комплекти|Sets", "Фотоапарати|Cameras"
];
export function subgroup(p: any) {
  return p.sub || groups[p.id - 1] || "Други|Other";
}
export function photo(p: any, angle = "") {
  return p.photo ? "/api?image=" + p.photo : "/" + angle + p.image + ".webp";
}
