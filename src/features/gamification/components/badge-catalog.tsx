import { Lock } from "lucide-react";
import { ConfirmActionForm } from "@/components/form/confirm-action-form";
import { Badge } from "@/components/ui/badge";
import { setBadgeVisibilityAction } from "../actions";
import { iconFor } from "../constants";
import type { BadgeDef, MyBadge } from "../server/queries";

/** Every badge with its criterion. Earned ones can be shown or hidden on the public profile (D-67). */
export function BadgeCatalog({ catalog, mine }: { catalog: BadgeDef[]; mine: MyBadge[] }) {
  const earned = new Map(mine.map((badge) => [badge.badge_code, badge]));

  return (
    <section aria-labelledby="medalhas" className="grid gap-3">
      <h2 id="medalhas" className="text-lg font-medium">
        Medalhas ({earned.size} de {catalog.length})
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {catalog.map((badge) => {
          const own = earned.get(badge.code);
          const Icon = own ? iconFor(badge.icon) : Lock;
          return (
            <li key={badge.code} className={`grid gap-2 rounded-xl border p-4 ${own ? "border-success" : "border-border"}`}>
              <div className="flex items-start gap-3">
                <Icon aria-hidden="true" className={`mt-0.5 size-6 shrink-0 ${own ? "text-success" : "text-muted-foreground"}`} />
                <div className="grid gap-1">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    {badge.name}
                    <Badge variant="outline" className={own ? "border-success text-success" : "text-muted-foreground"}>
                      {own ? "Conquistada" : "Bloqueada"}
                    </Badge>
                  </p>
                  <p className="text-sm text-muted-foreground">{own ? badge.description : `Como conquistar: ${badge.criterion}`}</p>
                </div>
              </div>
              {own ? (
                <div className="grid gap-1 border-t border-border pt-2">
                  <p className="text-sm text-muted-foreground">
                    {own.is_public ? "Aparece no seu perfil público." : "Não aparece no seu perfil público."}
                  </p>
                  <ConfirmActionForm
                    action={setBadgeVisibilityAction.bind(null, badge.code, !own.is_public)}
                    label={own.is_public ? "Ocultar do perfil" : "Mostrar no perfil"}
                    pendingLabel="Salvando…"
                  />
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
