import { CardImage } from "@/components/card-image";

/** Фото картки на сторінці деталей: рамка-плитка, як у сітках, але фото показано повністю. */
export function CardDetailImage({ path, alt }: { path: string; alt: string }) {
  return (
    <div className="mx-auto w-full max-w-[18rem] self-start rounded-tile border border-line bg-surface p-2 md:mx-0">
      <CardImage path={path} alt={alt} fit="contain" priority sizes="18rem" />
    </div>
  );
}
