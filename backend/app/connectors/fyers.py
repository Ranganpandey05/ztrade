from fyers_apiv3 import fyersModel
import asyncio
from typing import Dict, Any, List

class FyersConnector:
    def __init__(self, client_id: str = "", secret_key: str = "", redirect_uri: str = ""):
        self.client_id = client_id
        self.secret_key = secret_key
        self.redirect_uri = redirect_uri
        self.access_token = None
        self.fyers_model = None

    def set_credentials(self, client_id: str, secret_key: str, redirect_uri: str):
        self.client_id = client_id
        self.secret_key = secret_key
        self.redirect_uri = redirect_uri

    def generate_auth_url(self) -> str:
        """
        Generates the Fyers authorization URL where the user logs in.
        """
        session = fyersModel.SessionModel(
            client_id=self.client_id,
            secret_key=self.secret_key,
            redirect_uri=self.redirect_uri,
            response_type="code",
            grant_type="authorization_code"
        )
        return session.generate_authcode()

    async def exchange_code_for_token(self, auth_code: str) -> str:
        """
        Exchanges the authorization code for a dynamic access token.
        """
        loop = asyncio.get_running_loop()
        session = fyersModel.SessionModel(
            client_id=self.client_id,
            secret_key=self.secret_key,
            redirect_uri=self.redirect_uri,
            response_type="code",
            grant_type="authorization_code"
        )
        session.set_token(auth_code)
        
        # Session calls are blocking, run in executor
        response = await loop.run_in_executor(None, lambda: session.generate_token())
        
        if "access_token" in response:
            self.access_token = response["access_token"]
            self.fyers_model = fyersModel.FyersModel(
                client_id=self.client_id,
                token=self.access_token,
                is_async=False
            )
            return self.access_token
        else:
            raise ValueError(f"Failed to generate access token: {response}")

    def initialize_with_token(self, access_token: str):
        """
        Initializes the FyersModel directly if access token is already known.
        """
        self.access_token = access_token
        self.fyers_model = fyersModel.FyersModel(
            client_id=self.client_id,
            token=self.access_token,
            is_async=False
        )

    async def get_profile(self) -> Dict[str, Any]:
        """
        Fetches Fyers profile details.
        """
        if not self.fyers_model:
            raise ValueError("Fyers model not initialized. Authenticate first.")
        loop = asyncio.get_running_loop()
        response = await loop.run_in_executor(None, lambda: self.fyers_model.get_profile())
        return response

    async def get_holdings(self) -> List[Dict[str, Any]]:
        """
        Fetches user holdings from Fyers account.
        """
        if not self.fyers_model:
            raise ValueError("Fyers model not initialized. Authenticate first.")
        loop = asyncio.get_running_loop()
        response = await loop.run_in_executor(None, lambda: self.fyers_model.holdings())
        return response.get("holdings", [])

    async def place_order(self, order_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Places a stock order on Fyers.
        """
        if not self.fyers_model:
            raise ValueError("Fyers model not initialized. Authenticate first.")
        loop = asyncio.get_running_loop()
        response = await loop.run_in_executor(None, lambda: self.fyers_model.place_order(data=order_data))
        return response

    async def get_quotes(self, symbols: str) -> Dict[str, Any]:
        """
        Fetches quotes for comma separated symbol string.
        """
        if not self.fyers_model:
            raise ValueError("Fyers model not initialized. Authenticate first.")
        loop = asyncio.get_running_loop()
        response = await loop.run_in_executor(None, lambda: self.fyers_model.quotes(data={"symbols": symbols}))
        return response

fyers_connector = FyersConnector()
