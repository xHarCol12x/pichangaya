import { IsEmail, IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

const MIN_LENGTH_MESSAGE = 'La contraseña debe tener al menos 6 caracteres.';

export class ForgotPasswordDto {
    @IsEmail({}, { message: 'El correo electrónico proporcionado no es válido.' })
    email: string;
}

export class ResetPasswordDto {
    @IsString()
    @IsNotEmpty({ message: 'El token es obligatorio.' })
    @MaxLength(200)
    token: string;

    @IsString({ message: 'La contraseña debe ser una cadena de texto.' })
    @MinLength(6, { message: MIN_LENGTH_MESSAGE })
    newPassword: string;
}

export class ChangePasswordDto {
    @IsString({ message: 'La contraseña actual es obligatoria.' })
    @IsNotEmpty({ message: 'La contraseña actual es obligatoria.' })
    currentPassword: string;

    @IsString({ message: 'La contraseña debe ser una cadena de texto.' })
    @MinLength(6, { message: MIN_LENGTH_MESSAGE })
    newPassword: string;
}
