import {
  currentTenant,
  TenantAccessError,
  TenantContextMissingError,
  type TenantContext,
} from "./context";

/** The slice of Prisma's DMMF the extension needs (Prisma.dmmf.datamodel.models). */
export interface ModelMeta {
  name: string;
  fields: readonly {
    name: string;
    kind: string;
    type: string;
    isList: boolean;
    isRequired?: boolean;
  }[];
}

export interface TenancyOptions {
  /** The scalar every tenant table carries. */
  clientField?: string;
  /** Tables that have the client column but are managed by hand (e.g. Institute). */
  exclude?: readonly string[];
  /** Tables additionally limited to the caller's institute when it is bound. */
  instituteScoped?: readonly string[];
  /**
   * Like instituteScoped, but rows with no institute stay visible to every
   * institute (e.g. users: client-wide staff such as head-office admins).
   */
  instituteShared?: readonly string[];
  /**
   * Tables with no institute column of their own that belong to one through a
   * relation path, e.g. ClassSession → ["cohort"], AttendanceRecord →
   * ["session", "cohort"]. Limited like instituteScoped when one is bound.
   */
  instituteVia?: Readonly<Record<string, readonly string[]>>;
  instituteField?: string;
}

type Args = Record<string, unknown>;
type Where = Record<string, unknown> | undefined;

const WHERE_OPS = new Set([
  "findUnique",
  "findUniqueOrThrow",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "count",
  "aggregate",
  "groupBy",
  "update",
  "updateMany",
  "updateManyAndReturn",
  "upsert",
  "delete",
  "deleteMany",
]);
const DATA_OPS = new Set(["create", "update", "upsert", "updateMany", "updateManyAndReturn"]);
const MANY_DATA_OPS = new Set(["createMany", "createManyAndReturn"]);

/** Which models are tenant tables, and where their relations point. */
export interface TenancyMap {
  tenant: Set<string>;
  /** Tenant tables whose client column may be null: rows of the platform owner. */
  platform: Set<string>;
  institute: Set<string>;
  /** Institute-limited tables whose rows without an institute are shared. */
  instituteShared: Set<string>;
  /** model -> relation path to a table with the institute column. */
  instituteVia: Map<string, readonly string[]>;
  /** model -> relation field -> target model */
  relations: Map<string, Map<string, string>>;
  /** model -> every field name */
  fields: Map<string, Set<string>>;
  clientField: string;
  instituteField: string;
}

export function buildTenancyMap(
  models: readonly ModelMeta[],
  options: TenancyOptions = {},
): TenancyMap {
  const clientField = options.clientField ?? "clientId";
  const instituteField = options.instituteField ?? "instituteId";
  const exclude = new Set(options.exclude ?? []);
  const tenant = new Set<string>();
  const platform = new Set<string>();
  const institute = new Set<string>();
  const relations = new Map<string, Map<string, string>>();
  const fields = new Map<string, Set<string>>();
  for (const m of models) {
    fields.set(m.name, new Set(m.fields.map((f) => f.name)));
    const rel = new Map<string, string>();
    for (const f of m.fields) if (f.kind === "object") rel.set(f.name, f.type);
    relations.set(m.name, rel);
    if (exclude.has(m.name)) continue;
    const field = m.fields.find((f) => f.name === clientField && f.kind === "scalar");
    if (!field) continue;
    tenant.add(m.name);
    if (field.isRequired === false) platform.add(m.name);
  }
  const instituteShared = new Set<string>();
  for (const [list, target] of [
    [options.instituteScoped, institute],
    [options.instituteShared, instituteShared],
  ] as const) {
    for (const name of list ?? []) {
      const m = models.find((x) => x.name === name);
      if (!m?.fields.some((f) => f.name === instituteField)) {
        throw new Error(`institute-limited model ${name} has no ${instituteField} field`);
      }
      target.add(name);
    }
  }
  const instituteVia = new Map<string, readonly string[]>();
  for (const [name, path] of Object.entries(options.instituteVia ?? {})) {
    // Walk the path to check it ends at an institute-limited table.
    let model = name;
    for (const rel of path) {
      const next = models.find((x) => x.name === model)?.fields.find((f) => f.name === rel);
      if (!next || next.kind !== "object") {
        throw new Error(`instituteVia ${name}: ${model} has no relation ${rel}`);
      }
      model = next.type;
    }
    if (!institute.has(model)) {
      throw new Error(`instituteVia ${name}: ${model} is not institute-scoped`);
    }
    instituteVia.set(name, path);
  }
  return {
    tenant,
    platform,
    institute,
    instituteShared,
    instituteVia,
    relations,
    fields,
    clientField,
    instituteField,
  };
}

const isObj = (v: unknown): v is Args => !!v && typeof v === "object" && !Array.isArray(v);
const each = (v: unknown, fn: (x: unknown) => unknown): unknown =>
  Array.isArray(v) ? v.map(fn) : fn(v);

/**
 * Tags create data (and every nested create under it) with the client id.
 * Returns new objects; the caller's data is never mutated.
 */
function tagCreate(
  map: TenancyMap,
  model: string,
  data: unknown,
  clientId: string | null,
): unknown {
  if (!isObj(data)) return data;
  const out: Args = { ...data };
  if (map.tenant.has(model)) out[map.clientField] = clientId;
  tagNested(map, model, out, clientId);
  return out;
}

/** Walks relation fields of a create/update payload and tags nested creates. */
function tagNested(map: TenancyMap, model: string, data: Args, clientId: string | null): void {
  const rels = map.relations.get(model);
  if (!rels) return;
  for (const [field, target] of rels) {
    const ops = data[field];
    if (!isObj(ops)) continue;
    const next: Args = { ...ops };
    if (ops.create !== undefined) {
      next.create = each(ops.create, (c) => tagCreate(map, target, c, clientId));
    }
    if (isObj(ops.createMany)) {
      const cm = ops.createMany;
      next.createMany = {
        ...cm,
        data: each(cm.data as unknown, (c) => tagCreate(map, target, c, clientId)),
      };
    }
    if (ops.connectOrCreate !== undefined) {
      next.connectOrCreate = each(ops.connectOrCreate, (c) =>
        isObj(c) ? { ...c, create: tagCreate(map, target, c.create, clientId) } : c,
      );
    }
    if (ops.upsert !== undefined) {
      next.upsert = each(ops.upsert, (u) =>
        isObj(u)
          ? {
              ...u,
              create: tagCreate(map, target, u.create, clientId),
              update: tagUpdate(map, target, u.update, clientId),
            }
          : u,
      );
    }
    if (ops.update !== undefined) {
      next.update = each(ops.update, (u) => {
        if (!isObj(u)) return u;
        // List relations and filtered to-one updates use { where?, data }.
        const targetHasData = map.fields.get(target)?.has("data");
        if ("data" in u && isObj(u.data) && !targetHasData) {
          return { ...u, data: tagUpdate(map, target, u.data, clientId) };
        }
        return tagUpdate(map, target, u, clientId);
      });
    }
    data[field] = next;
  }
}

function tagUpdate(
  map: TenancyMap,
  model: string,
  data: unknown,
  clientId: string | null,
): unknown {
  if (!isObj(data)) return data;
  const out: Args = { ...data };
  // Never let an update move a row to another client.
  if (map.tenant.has(model) && map.clientField in out) delete out[map.clientField];
  tagNested(map, model, out, clientId);
  return out;
}

function scopeWhere(
  map: TenancyMap,
  model: string,
  where: Where,
  clientId: string | null,
  instituteId: string | null,
): Args {
  const out: Args = { ...(where ?? {}) };
  out[map.clientField] = clientId;
  if (instituteId && map.institute.has(model)) out[map.instituteField] = instituteId;
  const via = instituteId ? map.instituteVia.get(model) : undefined;
  if (via) {
    // e.g. { session: { cohort: { instituteId } } }, added with AND like below.
    const nested = via.reduceRight<Args>((inner, rel) => ({ [rel]: inner }), {
      [map.instituteField]: instituteId,
    });
    const and = out.AND === undefined ? [] : Array.isArray(out.AND) ? out.AND : [out.AND];
    out.AND = [...and, nested];
  }
  if (instituteId && map.instituteShared.has(model)) {
    // Added with AND so the caller's own filters (and a unique where) stay as they are.
    const and = out.AND === undefined ? [] : Array.isArray(out.AND) ? out.AND : [out.AND];
    out.AND = [
      ...and,
      { OR: [{ [map.instituteField]: instituteId }, { [map.instituteField]: null }] },
    ];
  }
  return out;
}

/**
 * Applies the current tenant context to one Prisma operation. Exported for
 * tests; the extension below is the only production caller.
 */
export function applyTenancy(
  map: TenancyMap,
  model: string | undefined,
  operation: string,
  args: Args | undefined,
  ctx: TenantContext | null,
): Args | undefined {
  if (!model || !map.tenant.has(model)) return args;
  const what = `${model}.${operation}`;
  if (!ctx) throw new TenantContextMissingError(what);
  if (ctx.kind === "system") return args;
  // The platform owner works as "client null": only their own rows, and only
  // in tables that allow a null client (their account, roles, audit trail,
  // notifications). Everything else is closed to them.
  if (ctx.kind === "platform" && !map.platform.has(model)) throw new TenantAccessError(what);
  const clientId = ctx.kind === "tenant" ? ctx.clientId : null;
  const instituteId = ctx.kind === "tenant" ? ctx.instituteId : null;

  const next: Args = { ...(args ?? {}) };
  if (WHERE_OPS.has(operation)) {
    next.where = scopeWhere(map, model, next.where as Where, clientId, instituteId);
  }

  if (operation === "create") {
    next.data = tagCreate(map, model, next.data, clientId);
  } else if (MANY_DATA_OPS.has(operation)) {
    next.data = each(next.data as unknown, (d) => tagCreate(map, model, d, clientId));
  } else if (operation === "upsert") {
    next.create = tagCreate(map, model, next.create, clientId);
    next.update = tagUpdate(map, model, next.update, clientId);
  } else if (DATA_OPS.has(operation)) {
    next.data = tagUpdate(map, model, next.data, clientId);
  }
  return next;
}

/**
 * The Prisma Client extension. Usage: `client.$extends(tenancyExtension(map))`.
 * Typed loosely so this package needs no Prisma dependency; query extensions
 * don't change the client's types.
 */
export function tenancyExtension(map: TenancyMap) {
  return {
    name: "examora-tenancy",
    query: {
      $allModels: {
        $allOperations(params: {
          model?: string;
          operation: string;
          args: Args;
          query: (args: Args) => Promise<unknown>;
        }) {
          const scoped = applyTenancy(
            map,
            params.model,
            params.operation,
            params.args,
            currentTenant(),
          );
          return params.query(scoped ?? params.args);
        },
      },
    },
  };
}

/**
 * Wraps a Prisma client so every query obeys the current tenant context.
 * Returns the same type: query extensions don't change it.
 */
export function withTenancy<C>(
  client: C,
  models: readonly ModelMeta[],
  options: TenancyOptions = {},
): C {
  const map = buildTenancyMap(models, options);
  return (client as unknown as { $extends: (ext: unknown) => unknown }).$extends(
    tenancyExtension(map),
  ) as C;
}
