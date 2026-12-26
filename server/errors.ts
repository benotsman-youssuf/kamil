export class PublishError extends Error {
  status: number;
  code: string;

  constructor(code: string, status = 400) {
    super(code);
    this.name = "PublishError";
    this.status = status;
    this.code = code;
  }
}
