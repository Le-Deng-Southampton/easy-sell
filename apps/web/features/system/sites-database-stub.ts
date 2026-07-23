const unavailable = () => {
  throw new Error("Database access is disabled in the Sites demo runtime.");
};

export const prisma: any = new Proxy(unavailable, {
  apply: unavailable,
  get: () => new Proxy(unavailable, { apply: unavailable, get: () => unavailable })
});
