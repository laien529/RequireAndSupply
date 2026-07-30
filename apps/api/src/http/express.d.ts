declare global {
  namespace Express {
    interface Request {
      traceId?: string;
      actor?: import('./request-actor.js').RequestActor;
    }
  }
}

export {};
