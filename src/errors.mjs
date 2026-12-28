export class FreeFireError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'FreeFireError';
    this.code = details.code;
    this.status = details.status;
  }
}
