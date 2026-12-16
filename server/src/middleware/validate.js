import AppError from "../utils/AppError.js";

export default function validate(schema, target = "body") {
  return (req, res, next) => {
    const result = schema.safeParse(req[target]);

    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join(".") || "request",
        message: issue.message,
      }));

      return next(new AppError(400, "Request validation failed.", details));
    }

    req.validated = req.validated || {};
    req.validated[target] = result.data;
    return next();
  };
}
