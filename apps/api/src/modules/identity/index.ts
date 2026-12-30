// The only file other modules may import.
export { IdentityModule } from "./identity.module.js";
export { findPeople, peopleByIds } from "./people.js";
export { authorize, authorizeSuperAdmin, findTeachers, requireActiveUser } from "./staff-rights.js";
