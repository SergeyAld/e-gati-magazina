export function Stock({ stock, t }: any) {
  return stock <= 10 ? <b className="low">{stock ? t("ОСТАВАТ " + stock + " БР.!", stock + " LEFT!") : t("ИЗЧЕРПАН", "SOLD OUT")}</b> : null;
}
