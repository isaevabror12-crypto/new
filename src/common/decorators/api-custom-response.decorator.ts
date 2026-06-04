import { applyDecorators, HttpStatus, Type } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiForbiddenResponse,
  ApiInternalServerErrorResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiUnauthorizedResponse,
  getSchemaPath,
} from '@nestjs/swagger';

import { ApiErrorDto } from '../dto';

type ErrorOption = boolean | string;

interface ApiCustomResponseConfig<TModel extends Type<unknown> | null = null> {
  model?: TModel;
  isPaginated?: boolean;
  status?: HttpStatus.OK | HttpStatus.CREATED;
  badRequest?: ErrorOption;
  unauthorized?: ErrorOption;
  forbidden?: ErrorOption;
  notFound?: ErrorOption;
  conflict?: ErrorOption;
  internalError?: ErrorOption;
}

export const ApiCustomResponse = <TModel extends Type<unknown> | null = null>(
  config: ApiCustomResponseConfig<TModel>,
) => {
  const {
    model,
    isPaginated = false,
    status = HttpStatus.OK,
    badRequest,
    unauthorized,
    forbidden,
    notFound,
    conflict,
    internalError,
  } = config;

  const decorators: MethodDecorator[] = [ApiExtraModels(ApiErrorDto)];

  if (model) {
    decorators.push(ApiExtraModels(model));
  }

  const successDecorator =
    status === HttpStatus.CREATED ? ApiCreatedResponse : ApiOkResponse;

  let successSchema: Record<string, unknown>;

  if (!model) {
    successSchema = {
      type: 'object',
      properties: {
        statusCode: { type: 'number', example: status },
      },
    };
  } else if (isPaginated) {
    successSchema = {
      type: 'object',
      properties: {
        data: {
          type: 'array',
          items: { $ref: getSchemaPath(model) },
        },
        meta: {
          type: 'object',
          properties: {
            page: { type: 'number', example: 1 },
            limit: { type: 'number', example: 20 },
            total: { type: 'number', example: 42 },
            totalPages: { type: 'number', example: 3 },
          },
        },
      },
    };
  } else {
    successSchema = { $ref: getSchemaPath(model) };
  }

  decorators.push(
    successDecorator({
      description: model
        ? isPaginated
          ? 'Paginated list'
          : 'Operation successful'
        : 'Operation completed successfully',
      schema: successSchema,
    }),
  );

  const addError = (
    fn: (opts: {
      description: string;
      schema: Record<string, unknown>;
    }) => MethodDecorator,
    option: ErrorOption | undefined,
    defaultDescription: string,
  ) => {
    if (!option) return;
    const description =
      typeof option === 'string' ? option : defaultDescription;
    decorators.push(
      fn({
        description,
        schema: { $ref: getSchemaPath(ApiErrorDto) },
      }),
    );
  };

  addError(ApiBadRequestResponse, badRequest, 'Bad Request');
  addError(ApiUnauthorizedResponse, unauthorized, 'Unauthorized');
  addError(ApiForbiddenResponse, forbidden, 'Forbidden');
  addError(ApiNotFoundResponse, notFound, 'Not Found');
  addError(ApiConflictResponse, conflict, 'Conflict');
  addError(
    ApiInternalServerErrorResponse,
    internalError,
    'Internal Server Error',
  );

  return applyDecorators(...decorators);
};
