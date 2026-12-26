import { ValidateBy, ValidationOptions } from 'class-validator';

const MAX_FLAGS = 60;

/** Object of permission flags: every value is a boolean or a limit (a number from 0). */
export function isFlagMap(value: unknown): value is Record<string, boolean | number> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    const entries = Object.entries(value);
    return (
        entries.length <= MAX_FLAGS &&
        entries.every(
            ([key, flag]) =>
                /^\w{1,50}$/.test(key) &&
                (typeof flag === 'boolean' ||
                    (typeof flag === 'number' && Number.isFinite(flag) && flag >= 0)),
        )
    );
}

export function IsFlagMap(options?: ValidationOptions): PropertyDecorator {
    return ValidateBy(
        {
            name: 'isFlagMap',
            validator: {
                validate: isFlagMap,
                defaultMessage: () => '$property solo admite permisos sí/no o límites numéricos.',
            },
        },
        options,
    );
}
