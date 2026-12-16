-- Va sola: un valor nuevo de enum no se puede usar en la misma transacción que lo crea.
alter type app_role add value if not exists 'familia';
