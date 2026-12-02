import type { SupabaseAdminClient } from '../supabase/admin';

// A stand-in for the service-role client, for testing what a lib function
// writes and what it undoes when a write fails, without a database. Every
// query is recorded as a Call, and answered by `respond`, which returns no
// rows and no error unless a test says otherwise.

export interface Call {
  table: string;
  op: 'select' | 'insert' | 'update' | 'delete' | 'upsert';
  payload?: unknown;
  filters: [string, unknown][];
}

export type Answer = { data: unknown; error: { message: string; code?: string } | null };

export interface FakeAuthUsers {
  /** Addresses that already have a sign-in, by id. */
  existing?: Record<string, string>;
}

export function fakeAdminClient(respond: (call: Call) => Partial<Answer> = () => ({}), auth: FakeAuthUsers = {}) {
  const calls: Call[] = [];
  const deletedUsers: string[] = [];
  const createdUsers: string[] = [];

  function query(table: string) {
    const call: Call = { table, op: 'select', filters: [] };
    let recorded = false;
    const record = () => {
      if (!recorded) calls.push(call);
      recorded = true;
    };
    const answer = (): Answer => {
      record();
      const { data = null, error = null } = respond(call);
      return { data, error };
    };

    const builder = {
      select: () => builder,
      insert: (payload: unknown) => ((call.op = 'insert'), (call.payload = payload), builder),
      upsert: (payload: unknown) => ((call.op = 'upsert'), (call.payload = payload), builder),
      update: (payload: unknown) => ((call.op = 'update'), (call.payload = payload), builder),
      delete: () => ((call.op = 'delete'), builder),
      eq: (column: string, value: unknown) => (call.filters.push([column, value]), builder),
      in: (column: string, value: unknown) => (call.filters.push([column, value]), builder),
      not: (column: string, _operator: string, value: unknown) => (call.filters.push([`not ${column}`, value]), builder),
      order: () => builder,
      range: () => builder,
      single: () => Promise.resolve(answer()),
      maybeSingle: () => Promise.resolve(answer()),
      then: <T>(onFulfilled: (value: Answer) => T, onRejected?: (reason: unknown) => T) =>
        Promise.resolve(answer()).then(onFulfilled, onRejected),
    };
    return builder;
  }

  const client = {
    from: query,
    auth: {
      admin: {
        createUser: async ({ email }: { email: string }) => {
          if (auth.existing?.[email]) {
            return { data: { user: null }, error: { message: 'already registered', code: 'email_exists' } };
          }
          const id = `user-for-${email}`;
          createdUsers.push(id);
          return { data: { user: { id } }, error: null };
        },
        listUsers: async () => ({
          data: { users: Object.entries(auth.existing ?? {}).map(([email, id]) => ({ id, email })) },
          error: null,
        }),
        deleteUser: async (id: string) => {
          deletedUsers.push(id);
          return { data: null, error: null };
        },
      },
    },
  };

  return {
    client: client as unknown as SupabaseAdminClient,
    calls,
    createdUsers,
    deletedUsers,
    /** The writes to a table, in order. */
    writesTo: (table: string) => calls.filter((call) => call.table === table && call.op !== 'select'),
  };
}
