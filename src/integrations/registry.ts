import { notFound } from "../domain/errors.js";
import type { Integration } from "../ports/integrations.js";

/** Registro central: a aplicação só conhece integrações por nome, através desta classe. */
export class IntegrationRegistry {
  private items = new Map<string, Integration>();
  register(i: Integration) {
    if (this.items.has(i.name)) throw new Error(`Integração duplicada: ${i.name}`);
    this.items.set(i.name, i);
    return this;
  }
  get(name: string): Integration {
    const i = this.items.get(name);
    if (!i) throw notFound(`Integração ${name} não existe.`);
    return i;
  }
  statuses() {
    return [...this.items.values()].map((i) => i.status());
  }
}
