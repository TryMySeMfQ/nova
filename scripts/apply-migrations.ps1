# Applies the pending Supabase migrations to the dev project (wpcfntjzihsnhcgzaowq).
# Run from the project root:  powershell -ExecutionPolicy Bypass -File scripts/apply-migrations.ps1
# It asks for your Supabase login (opens the browser) and the database password.
# The password is read into an environment variable for this run only and is never saved.
$ErrorActionPreference = "Stop"
$ref = "wpcfntjzihsnhcgzaowq"

npx supabase login
$secure = Read-Host "Senha do banco (Project Settings > Database)" -AsSecureString
$env:SUPABASE_DB_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure))

npx supabase link --project-ref $ref
Write-Host "`nMigrations que serão aplicadas:" -ForegroundColor Cyan
npx supabase db push --dry-run
$answer = Read-Host "`nAplicar agora? (s/n)"
if ($answer -eq "s") { npx supabase db push; Write-Host "Pronto. Volte ao Claude Code e avise." -ForegroundColor Green }
Remove-Item Env:SUPABASE_DB_PASSWORD
