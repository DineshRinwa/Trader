export function validate(schema) {
  return (req, res, next) => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (error) {
      return res.status(400).json({
        success: false,
        error: {
          message: 'Validation Error',
          issues: error.errors?.map((e) => ({
            field: e.path.join('.'),
            message: e.message,
          })),
        },
      });
    }
  };
}

