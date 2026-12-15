"use client";

import { useActionState, useMemo, useState } from "react";
import { FormMessage } from "@/components/form/form-message";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { idleState, type ActionState } from "@/features/identity/types";
import { setProfileSkillsAction } from "../actions";
import { MAX_PROFILE_SKILLS } from "../constants";
import type { Skill } from "../server/queries";

/** Lowercase and without accents, so "acessibilidade" finds "Acessibilidade web" and "ciencia" finds "Ciência". */
const normalize = (value: string) =>
  value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

type SkillPickerProps = {
  /** The whole catalog, already ordered by category and name. */
  catalog: Skill[];
  /** Ids of the skills the profile has today. */
  initialIds: string[];
  /** Defaults to saving the signed-in developer's own tags. A team passes its own action. */
  action?: (previous: ActionState, formData: FormData) => Promise<ActionState>;
  /** Explanatory text under the heading. */
  hint?: string;
  heading?: string;
  submitLabel?: string;
  /** Most tags selectable. Defaults to the profile limit (D-76); a project passes its own (D-108). */
  max?: number;
};

const PROFILE_HINT = `Escolha até ${MAX_PROFILE_SKILLS} tecnologias com as quais você trabalha. São informadas por você e a Nova não as verifica. Elas aparecem no seu perfil público e ajudam equipes a encontrar você.`;

export function SkillPicker({ catalog, initialIds, action = setProfileSkillsAction, hint = PROFILE_HINT, heading = "Habilidades", submitLabel = "Salvar habilidades", max = MAX_PROFILE_SKILLS }: SkillPickerProps) {
  const [state, formAction, pending] = useActionState(action, idleState);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(initialIds));
  const [query, setQuery] = useState("");
  const errors = state.fieldErrors ?? {};
  const limitReached = selected.size >= max;

  const groups = useMemo(() => {
    const term = normalize(query);
    const visible = term
      ? catalog.filter((s) => normalize(s.name).includes(term) || normalize(s.category).includes(term))
      : catalog;
    const byCategory = new Map<string, Skill[]>();
    for (const skill of visible) {
      byCategory.set(skill.category, [...(byCategory.get(skill.category) ?? []), skill]);
    }
    return [...byCategory.entries()];
  }, [catalog, query]);

  function toggle(id: string, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  return (
    <form action={formAction} className="grid gap-5" noValidate aria-labelledby="skills-heading">
      <div className="grid gap-1">
        <h2 id="skills-heading" className="text-lg font-medium">
          {heading}
        </h2>
        <p id="skills-hint" className="text-sm text-muted-foreground">
          {hint}
        </p>
      </div>

      <FormMessage state={state} />

      {/* The checkboxes below are display only; these hidden fields are what gets submitted. */}
      {[...selected].map((id) => (
        <input key={id} type="hidden" name="skillIds" value={id} />
      ))}

      <div className="grid gap-2">
        <Label htmlFor="skill-search">Buscar habilidade</Label>
        <Input
          id="skill-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          // Enter in the search box must not save the form.
          onKeyDown={(event) => {
            if (event.key === "Enter") event.preventDefault();
          }}
          autoComplete="off"
          placeholder="Por exemplo: React, Python, Figma"
          aria-describedby="skills-count"
        />
        <p id="skills-count" role="status" className="text-sm text-muted-foreground">
          {selected.size} de {max} selecionadas
          {limitReached ? ". Limite atingido: desmarque uma para escolher outra." : ""}
        </p>
      </div>

      {groups.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nenhuma habilidade encontrada para “{query}”. Se faltar uma tecnologia, peça para a equipe
          da Nova incluí-la no catálogo.
        </p>
      ) : (
        <div className="grid gap-5">
          {groups.map(([category, skills]) => (
            <fieldset key={category} className="grid gap-2">
              <legend className="mb-1 text-sm font-medium text-muted-foreground">{category}</legend>
              <ul className="grid gap-2 sm:grid-cols-2">
                {skills.map((skill) => {
                  const checked = selected.has(skill.id);
                  const inputId = `skill-${skill.slug}`;
                  return (
                    <li key={skill.id} className="flex items-center gap-3">
                      <Checkbox
                        id={inputId}
                        checked={checked}
                        disabled={!checked && limitReached}
                        onCheckedChange={(value) => toggle(skill.id, value === true)}
                      />
                      <Label htmlFor={inputId} className="font-normal">
                        {skill.name}
                      </Label>
                    </li>
                  );
                })}
              </ul>
            </fieldset>
          ))}
        </div>
      )}

      {errors.skillIds ? (
        <p role="alert" className="text-sm text-destructive">
          {errors.skillIds[0]}
        </p>
      ) : null}

      <Button type="submit" disabled={pending} aria-busy={pending} className="justify-self-start">
        {pending ? "Salvando…" : submitLabel}
      </Button>
    </form>
  );
}
