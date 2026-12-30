import fp from "fastify-plugin";
import fjwt from "@fastify/jwt";
import { isSiteOperator, siteOperatorMayCall, withoutCommercialData } from "@skyarc/shared";
import type { Env } from "@skyarc/config";
import type { FastifyReply, FastifyRequest } from "fastify";
import { forbidden, unauthorized } from "../lib/errors.js";
import type { AuthUser } from "../lib/rbac.js";

declare module "fastify" {
  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
  interface FastifyRequest {
    user: AuthUser;
  }
}

declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: AuthUser;
    user: AuthUser;
  }
}

export default fp(async (fastify, opts: { env: Env }) => {
  await fastify.register(fjwt, {
    secret: opts.env.JWT_ACCESS_SECRET,
  });

  fastify.addHook("preSerialization", async (request, _reply, payload) =>
    request.user && isSiteOperator(request.user) ? withoutCommercialData(payload) : payload
  );

  fastify.decorate(
    "authenticate",
    async (request: FastifyRequest, _reply: FastifyReply) => {
      try {
        await request.jwtVerify();
      } catch {
        throw unauthorized();
      }
      if (isSiteOperator(request.user) && !siteOperatorMayCall(request.method, request.routeOptions.url ?? "", request.body)) {
        throw forbidden();
      }
    }
  );
});
