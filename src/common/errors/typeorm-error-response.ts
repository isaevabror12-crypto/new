import { HttpStatus } from '@nestjs/common';

type PostgresDriverError = {
  code?: string;
  detail?: string;
};

export type TypeOrmHttpError = {
  statusCode: number;
  error: string;
  message: string;
};

export function mapTypeOrmErrorToHttp(exception: unknown): TypeOrmHttpError {
  const driverError = getDriverError(exception);

  switch (driverError?.code) {
    case '42P01':
      return {
        statusCode: HttpStatus.SERVICE_UNAVAILABLE,
        error: 'Service Unavailable',
        message:
          'Database schema is not ready. Run pending migrations before retrying this request.',
      };
    case '23505':
      return {
        statusCode: HttpStatus.CONFLICT,
        error: 'Conflict',
        message: 'The requested resource conflicts with existing data.',
      };
    case '23503':
      return {
        statusCode: HttpStatus.CONFLICT,
        error: 'Conflict',
        message: 'The request references related data that does not exist.',
      };
    case '22P02':
      return {
        statusCode: HttpStatus.BAD_REQUEST,
        error: 'Bad Request',
        message: 'The request contains an invalid database value.',
      };
    default:
      return {
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        error: 'Internal Server Error',
        message: 'An unexpected database error occurred.',
      };
  }
}

function getDriverError(exception: unknown): PostgresDriverError | undefined {
  if (!exception || typeof exception !== 'object') {
    return undefined;
  }

  if ('driverError' in exception) {
    return exception.driverError as PostgresDriverError;
  }

  return undefined;
}
