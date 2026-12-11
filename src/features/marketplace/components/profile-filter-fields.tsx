import { SelectField, toOptions } from "@/components/form/select-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AVAILABILITIES,
  AVAILABILITY_LABELS,
  EXPERIENCE_LABELS,
  EXPERIENCE_LEVELS,
  WORK_MODE_LABELS,
  WORK_MODES,
} from "@/features/identity/constants";
import type { ProfileFilters } from "../filters";

/** The profile filters, inside the tag form so one GET carries everything. Teams have no experience level. */
export function ProfileFilterFields({ filters, withExperience = true }: { filters: ProfileFilters; withExperience?: boolean }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <SelectField id="disponibilidade" label="Disponibilidade" emptyLabel="Qualquer" options={toOptions(AVAILABILITIES, AVAILABILITY_LABELS)} defaultValue={filters.availability ?? ""} />
      {withExperience ? (
        <SelectField id="nivel" label="Nível" emptyLabel="Qualquer" options={toOptions(EXPERIENCE_LEVELS, EXPERIENCE_LABELS)} defaultValue={filters.experience ?? ""} />
      ) : null}
      <SelectField id="modalidade" label="Modalidade" emptyLabel="Qualquer" options={toOptions(WORK_MODES, WORK_MODE_LABELS)} defaultValue={filters.workMode ?? ""} />
      <div className="grid gap-2">
        <Label htmlFor="local">Localização</Label>
        <Input id="local" name="local" maxLength={80} placeholder="Salvador" defaultValue={filters.location ?? ""} />
      </div>
    </div>
  );
}
