import { ArgumentsHost, Catch, ExceptionFilter, Logger } from '@nestjs/common';
import { QueryFailedError, TypeORMError } from 'typeorm';
import { Request, Response } from 'express';
import { mapTypeOrmErrorToHttp } from '../errors/typeorm-error-response';

@Catch(TypeORMError, QueryFailedError)
export class TypeOrmExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(TypeOrmExceptionFilter.name);

  catch(exception: TypeORMError, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const error = mapTypeOrmErrorToHttp(exception);

    this.logger.error(
      `Database request failed with ${error.statusCode} on ${request.method} ${request.url}`,
    );

    response.status(error.statusCode).json({
      statusCode: error.statusCode,
      error: error.error,
      message: error.message,
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }
}
