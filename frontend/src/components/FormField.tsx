import type { TextFieldProps } from '@mui/material/TextField';
import TextField from '@mui/material/TextField';
import { useField } from 'formik';
import React from 'react';
interface FormFieldProps extends Omit<TextFieldProps, 'name'> {
  name: string;
}

const FormField: React.FC<FormFieldProps> = ({ name, ...props }) => {
  const [field, meta] = useField(name);

  const error = meta.touched && meta.error;
  const errorMessage = error ? String(meta.error) : '';

  return (
    <TextField
      {...props}
      {...field}
      error={Boolean(error)}
      helperText={errorMessage}
    />
  );
};

export default FormField; 