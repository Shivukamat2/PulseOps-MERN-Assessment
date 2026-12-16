export default class AppError extends Error {
  constructor(statusCode, message, details) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.isOperational = true;

    if (details) {
      this.details = details;
    }
  }
}
