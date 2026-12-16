export function adjustMonitorTotal(pagination, amount) {
  if (!pagination) {
    return pagination;
  }

  const total = Math.max(0, pagination.total + amount);
  return {
    ...pagination,
    total,
    totalPages: Math.ceil(total / pagination.limit),
  };
}
