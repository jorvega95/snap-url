export class HttpError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
    this.name = "HttpError";
  }
}

export class NotFoundError extends HttpError {
  constructor(resource = "Recurso") {
    super(404, `${resource} no encontrada`);
    this.name = "NotFoundError";
  }
}