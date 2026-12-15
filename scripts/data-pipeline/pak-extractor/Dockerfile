FROM mcr.microsoft.com/dotnet/sdk:10.0

RUN apt-get update && apt-get install -y --no-install-recommends \
    git \
    libfontconfig1 \
    libfreetype6 \
    ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /src

RUN git clone --depth 1 https://github.com/FabianFG/CUE4Parse.git /src/CUE4Parse

COPY PalExtractor.csproj Program.cs /src/PalExtractor/

WORKDIR /src/PalExtractor
RUN dotnet publish -c Release -o /app

WORKDIR /app
ENTRYPOINT ["dotnet", "/app/PalExtractor.dll"]
