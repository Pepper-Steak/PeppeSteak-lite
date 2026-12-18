-- Web 公開を後の版へ回したため、公開名の上限を消す。
ALTER TABLE lending_lendings DROP COLUMN public_name_count;
