export const categories = "Гейминг|Gaming,Електроника|Electronics,Компютри|Computers,Книги|Books,Играчки|Toys,Настолни игри|Board games,Дом и стил|Home & lifestyle,Спорт|Outdoor,Колекционерски|Collectibles,Подаръци|Gifts".split(",").map((s, i) => ({
  id: i + 1,
  name: s.split("|")[0],
  en: s.split("|")[1]
}));
export const products = `Auralis|Nova X5|Безжични слушалки|Wireless headphones|2|129|199|Bluetooth 5.3 · ANC · 40 h
Pulse|Dual Pro|Гейм контролер|Game controller|1|49|69|USB-C · PC / Android
Boom|Wave 4|Bluetooth колонка|Bluetooth speaker|2|79|119|IP67 · 20 W
Orbit|Fit S2|Смарт часовник|Smart watch|2|89|139|AMOLED · 44 mm
Pulse|Core RGB|Механична клавиатура|Mechanical keyboard|3|65|99|USB · QWERTY
Pulse|Vector 8|Геймърска мишка|Gaming mouse|3|39|59|8000 DPI · 72 g
Lumina|Retro M|Фотоапарат|Camera|2|549|0|24 MP · 4K
Auralis|Pods Air|Безжични слушалки|Earbuds|2|59|0|TWS · 24 h
Atlas|Everest|Приключенски роман|Adventure novel|4|16|0|BG · 320 p.
Brix|Turbo|Конструктор|Building kit|5|24|0|6+ · 126 pcs
Myth|Drakon|Настолна игра|Board game|6|44|55|12+ · 2–5 · 60 min
Nord|Leaf|Настолна лампа|Desk lamp|7|28|0|LED · 9 W
Trail|Alpine|Туристическа раница|Hiking backpack|8|75|0|35 L · 890 g
Myth|Cosmo|Фигурка|Figure|9|22|0|Vinyl · 14 cm
Nord|Mystery|Подаръчна кутия|Gift box|10|30|0|20 × 20 × 20 cm
Lumina|Mini|Моментен фотоапарат|Instant camera|2|94|0|62 × 46 mm`.split("\n").map((s, i) => {
  const [brand, model, name, en, cat, price, old, spec] = s.split("|");
  return {
    id: i + 1,
    image: i + 1,
    brand,
    model,
    name,
    en,
    cat: +cat,
    price: +price * 100,
    old: +old * 100,
    spec,
    stock: 12 + i,
    variants: i === 8 ? "Soft,Hard" : "Standard,Gift wrap"
  };
});
