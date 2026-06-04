import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import 'multer';

import { FileUploadPipeOptions } from '@common/interfaces';

@Injectable()
export class FileUploadPipe
  implements
    PipeTransform<
      Express.Multer.File | undefined,
      Express.Multer.File | undefined
    >
{
  constructor(private readonly options: FileUploadPipeOptions) {}

  transform(
    file: Express.Multer.File | undefined,
  ): Express.Multer.File | undefined {
    if (!file) {
      if (this.options.required === false) return undefined;
      throw new BadRequestException('File is required');
    }

    if (file.size > this.options.maxBytes) {
      throw new BadRequestException(
        `File exceeds max size ${this.options.maxBytes} bytes`,
      );
    }

    if (!this.options.mimeTypes.includes(file.mimetype)) {
      throw new BadRequestException(
        `File type ${file.mimetype} is not allowed`,
      );
    }

    return file;
  }
}
