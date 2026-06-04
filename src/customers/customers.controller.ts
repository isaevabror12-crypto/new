import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiExtraModels,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
  getSchemaPath,
} from '@nestjs/swagger';

import { Roles } from '../auth/decorators';
import { UserRole } from '@common/enums';
import { ApiCustomResponse } from '../common/decorators';
import { ApiErrorDto } from '../common/dto';

import { CustomersService } from './customers.service';
import {
  AddCustomerContractDto,
  CreateCustomerDto,
  CustomerContractResponseDto,
  ListCustomerContractsQueryDto,
  ListCustomersQueryDto,
  UpdateCustomerDto,
} from './dto';
import { Customer } from './entities';

@ApiTags('Customers')
@ApiBearerAuth()
@Controller('customers')
export class CustomersController {
  constructor(private readonly customersService: CustomersService) {}

  @Roles(
    UserRole.ADMIN,
    UserRole.SALES_MANAGER,
    UserRole.STORE_MANAGER,
    UserRole.SCM,
    UserRole.ACCOUNTANT,
  )
  @ApiOperation({ summary: 'Create a customer' })
  @ApiCustomResponse({
    model: Customer,
    status: HttpStatus.CREATED,
    badRequest: true,
    unauthorized: true,
    forbidden: true,
    conflict: 'TIN or sapId already exists',
  })
  @Post()
  create(@Body() createCustomerDto: CreateCustomerDto) {
    return this.customersService.create(createCustomerDto);
  }

  @ApiOperation({ summary: 'List customers' })
  @ApiCustomResponse({
    model: Customer,
    isPaginated: true,
    unauthorized: true,
  })
  @Get()
  findAll(@Query() query: ListCustomersQueryDto) {
    return this.customersService.findAll(query);
  }

  @ApiOperation({ summary: 'Get a customer by id (includes contracts)' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiCustomResponse({
    model: Customer,
    badRequest: 'Invalid id format',
    unauthorized: true,
    notFound: true,
  })
  @Get(':id')
  findOne(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.customersService.findOne(id);
  }

  @ApiOperation({
    summary:
      "List a customer's contracts. Optional `isActive` filter; sorted by createdAt ASC.",
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiExtraModels(ApiErrorDto, CustomerContractResponseDto)
  @ApiOkResponse({
    description: "Customer's contracts",
    schema: {
      type: 'array',
      items: { $ref: getSchemaPath(CustomerContractResponseDto) },
    },
  })
  @ApiBadRequestResponse({
    description: 'Invalid id format or query',
    schema: { $ref: getSchemaPath(ApiErrorDto) },
  })
  @ApiUnauthorizedResponse({ schema: { $ref: getSchemaPath(ApiErrorDto) } })
  @ApiNotFoundResponse({ schema: { $ref: getSchemaPath(ApiErrorDto) } })
  @Get(':id/contracts')
  findContracts(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: ListCustomerContractsQueryDto,
  ) {
    return this.customersService.findContracts(id, query);
  }

  @Roles(
    UserRole.ADMIN,
    UserRole.SALES_MANAGER,
    UserRole.STORE_MANAGER,
    UserRole.SCM,
    UserRole.ACCOUNTANT,
  )
  @ApiOperation({
    summary:
      'Update a customer. Pass `addContractNumbers` / `removeContractNumbers` to mutate the contract list (idempotent, swap-safe; cannot empty out the last contract).',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiCustomResponse({
    model: Customer,
    badRequest:
      'Invalid payload, overlap between add/remove, or net-zero contracts',
    unauthorized: true,
    forbidden: true,
    notFound: true,
    conflict: 'TIN or sapId already exists',
  })
  @Patch(':id')
  update(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() updateCustomerDto: UpdateCustomerDto,
  ) {
    return this.customersService.update(id, updateCustomerDto);
  }

  @Roles(
    UserRole.ADMIN,
    UserRole.SALES_MANAGER,
    UserRole.STORE_MANAGER,
    UserRole.SCM,
    UserRole.ACCOUNTANT,
  )
  @ApiOperation({
    summary:
      'Add a contract to a customer. Revives an inactive row when one exists for the same number on this customer (preserves id/createdAt); otherwise inserts a new row. 409 if the number is already active on this customer.',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiCustomResponse({
    model: CustomerContractResponseDto,
    status: HttpStatus.CREATED,
    badRequest: 'Invalid id format or payload',
    unauthorized: true,
    forbidden: true,
    notFound: 'Customer not found',
    conflict: 'Customer already has an active contract with this number',
  })
  @Post(':id/contracts')
  addContract(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: AddCustomerContractDto,
  ) {
    return this.customersService.addContract(id, dto);
  }

  @Roles(
    UserRole.ADMIN,
    UserRole.SALES_MANAGER,
    UserRole.STORE_MANAGER,
    UserRole.SCM,
    UserRole.ACCOUNTANT,
  )
  @ApiOperation({
    summary:
      "Remove a contract from a customer. Soft-delete (flips isActive to false; row is preserved). 400 if it would leave the customer with no active contracts. Idempotent on already-inactive rows. 404 if the contract doesn't belong to this customer.",
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiParam({ name: 'contractId', format: 'uuid' })
  @ApiCustomResponse({
    badRequest: "Cannot remove the customer's last active contract",
    unauthorized: true,
    forbidden: true,
    notFound: 'Customer or contract not found',
  })
  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete(':id/contracts/:contractId')
  removeContract(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Param('contractId', new ParseUUIDPipe()) contractId: string,
  ) {
    return this.customersService.removeContract(id, contractId);
  }
}
