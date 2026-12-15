import { ConfirmActionForm } from "@/components/form/confirm-action-form";
import { setFavoriteAction } from "../actions";

/** Companies bookmark developer/team; developers bookmark project (D-108). The caller decides whether to render it. */
export function FavoriteButton({ kind, id, name, favorite }: { kind: "developer" | "team" | "project"; id: string; name: string; favorite: boolean }) {
  return (
    <ConfirmActionForm
      action={setFavoriteAction.bind(null, kind, id, !favorite)}
      label={favorite ? "Remover dos favoritos" : "Favoritar"}
      pendingLabel="Salvando…"
      variant={favorite ? "outline" : "secondary"}
      ariaLabel={`${favorite ? "Remover dos favoritos" : "Favoritar"}: ${name}`}
    />
  );
}
