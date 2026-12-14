import type { AccountUser } from "../shared/dto";
import type { Database } from "./db/client";
import type { Env } from "./env";

export interface AppContext {
  Bindings: Env;
  Variables: {
    db: Database;
    adminEmail: string;
    user: AccountUser | undefined;
    sessionToken: string | undefined;
  };
}
