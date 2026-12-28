/**
 * Instrumenta a instância do Firestore Admin SDK para contar leituras
 * (documentos retornados por qualquer `.get()`, seguindo o modelo de
 * cobrança do Firestore: 1 leitura por documento, inclusive quando não
 * existe) e escritas (`.set`/`.update`/`.delete`/`.create`), sem
 * depender de mocks — roda contra o emulador real (ver package.json
 * script "test").
 *
 * Usa um Proxy recursivo: qualquer método encadeável (where, orderBy,
 * limit, doc, collection...) continua instrumentado no objeto
 * retornado, então funciona para queries compostas e referências de
 * documento igual.
 */
import type { Firestore } from "firebase-admin/firestore";

export interface FirestoreOpCounters {
  reads: number;
  writes: number;
}

type AnyFn = (...args: unknown[]) => unknown;

function wrap<T extends object>(target: T, counters: FirestoreOpCounters): T {
  return new Proxy(target, {
    get(obj, prop, receiver) {
      const value = Reflect.get(obj, prop, receiver);
      if (typeof value !== "function") return value;
      const fn = value as AnyFn;

      if (prop === "get") {
        return async (...args: unknown[]) => {
          const result = await fn.apply(obj, args);
          const snap = result as { docs?: unknown[] };
          counters.reads += Array.isArray(snap.docs) ? snap.docs.length : 1;
          return result;
        };
      }
      if (prop === "set" || prop === "update" || prop === "delete" || prop === "create") {
        return async (...args: unknown[]) => {
          counters.writes += 1;
          return fn.apply(obj, args);
        };
      }

      return (...args: unknown[]) => {
        const result = fn.apply(obj, args);
        if (result && typeof result === "object" && typeof (result as { get?: unknown }).get === "function") {
          return wrap(result as object, counters);
        }
        return result;
      };
    },
  }) as T;
}

export function instrumentFirestore(firestoreInstance: Firestore) {
  const counters: FirestoreOpCounters = { reads: 0, writes: 0 };
  const originalCollection = firestoreInstance.collection.bind(firestoreInstance);

  (firestoreInstance as unknown as { collection: typeof originalCollection }).collection = ((path: string) =>
    wrap(originalCollection(path), counters)) as typeof originalCollection;

  return {
    counters,
    reset(): void {
      counters.reads = 0;
      counters.writes = 0;
    },
    restore(): void {
      (firestoreInstance as unknown as { collection: typeof originalCollection }).collection = originalCollection;
    },
  };
}
