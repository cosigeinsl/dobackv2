// Express.Request.user is typed via Express.User in types/auth.ts (Express.User extends RequestUser).
// Do not augment Request.user here to avoid conflict with @types/passport (Request.user?: User).
export {};
