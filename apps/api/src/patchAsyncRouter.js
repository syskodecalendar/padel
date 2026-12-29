import express from "express";

const Router = express.Router;
const Route = express.Route;

function wrapHandler(handler) {
  if (typeof handler !== "function") return handler;
  return function asyncGuard(req, res, next) {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

function wrapHandlers(handlers) {
  return handlers.map(wrapHandler);
}

for (const method of ["get", "post", "put", "patch", "delete", "use"]) {
  const nativeRouter = Router.prototype[method];
  Router.prototype[method] = function routeWithAsyncGuard(path, ...handlers) {
    return nativeRouter.call(this, path, ...wrapHandlers(handlers));
  };
}

for (const method of ["get", "post", "put", "patch", "delete", "all"]) {
  const nativeRoute = Route.prototype[method];
  Route.prototype[method] = function routeMethodWithAsyncGuard(...handlers) {
    return nativeRoute.call(this, ...wrapHandlers(handlers));
  };
}
