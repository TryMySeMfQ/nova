import { SelectField, toOptions } from "@/components/form/select-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EXPERIENCE_LABELS, EXPERIENCE_LEVELS } from "@/features/identity/constants";
import type { ProjectFilters } from "../filters";

/** The non-tag filters of Explorar projetos (D-108), inside the tag form so one GET carries everything. */
export function ProjectFilterFields({
  filters,
  q,
  minText,
  showFavorites,
}: {
  filters: ProjectFilters;
  q?: string;
  minText?: string;
  /** Only a signed-in developer can filter by favorites; the caller decides whether to render it. */
  showFavorites: boolean;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div className="grid gap-2">
        <Label htmlFor="q">Buscar</Label>
        <Input id="q" name="q" type="search" defaultValue={q} placeholder="Ex.: aplicativo, site, loja" maxLength={100} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="min">Paga pelo menos (R$)</Label>
        <Input id="min" name="min" inputMode="decimal" defaultValue={minText} placeholder="1000" />
      </div>
      <SelectField
        id="nivel"
        label="Nível desejado"
        emptyLabel="Qualquer"
        options={toOptions(EXPERIENCE_LEVELS, EXPERIENCE_LABELS)}
        defaultValue={filters.difficulty ?? ""}
      />
      <div className="grid gap-2">
        <Label htmlFor="prazo">Prazo até</Label>
        <Input id="prazo" name="prazo" type="date" defaultValue={filters.deadlineBefore ?? ""} />
      </div>
      {showFavorites ? (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="favoritos" value="1" defaultChecked={filters.favoritesOnly} className="size-4 accent-primary" />
          Só favoritos
        </label>
      ) : null}
    </div>
  );
}
